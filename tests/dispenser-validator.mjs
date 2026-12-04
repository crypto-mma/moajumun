import assert from 'node:assert/strict';
import test from 'node:test';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, mkdir, rm } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { ComputeBudgetProgram, Connection, SystemProgram, Transaction, sendAndConfirmTransaction } from '@solana/web3.js';
import { createMint, getAccount, getOrCreateAssociatedTokenAccount, mintToChecked } from '@solana/spl-token';
import { key } from '../lib/keys.mjs';
import { addresses, instructions, programId, TIERS, TREASURY, UNIT } from '../lib/program.mjs';
import { claimGrant, configureGrant, dispenserId, grantAccounts } from '../lib/dispenser.mjs';

test('시험용 USDC 지급과 공동주문 · 독립 로컬 검증기', { timeout: 120_000 }, async t => {
  await mkdir('keys', {recursive: true, mode: 0o700});
  const ledger = await mkdtemp('keys/dispenser-validator-');
  const payer = key('deployer'), buyer = key('test-alice'), other = key('test-bob');
  const port = Number(process.env.DISPENSER_TEST_PORT ?? 26771);
  const local = new Connection('http://127.0.0.1:'+port, 'confirmed');
  const validator = spawn('solana-test-validator', ['--quiet','--ledger',ledger,'--bind-address','127.0.0.1',
    '--rpc-port',String(port),'--faucet-port',String(port+2),'--gossip-port',String(port+3),
    '--dynamic-port-range',(port+4)+'-'+(port+40),'--mint',payer.publicKey.toBase58(),
    '--bpf-program',programId.toBase58(),process.env.GROUP_ORDER_SO ?? 'target/deploy/group_order.so',
    '--bpf-program',dispenserId.toBase58(),'target/deploy/trial_dispenser.so'], {stdio:'ignore'});
  const exited = once(validator,'exit');
  t.after(async () => {
    // Allow the RPC client to unsubscribe and close its idle confirmation socket.
    await delay(1200);
    validator.kill('SIGTERM');
    await exited;
    await rm(ledger,{recursive:true,force:true});
  });
  for (let i=0; ; i++) {
    assert(validator.exitCode === null && i < 80, '검증기 시작 실패: 포트와 프로그램 빌드를 확인하세요.');
    try { if (await local.getSlot() >= 5 && await local.getBalance(payer.publicKey) > 0) break; } catch { /* starting up */ }
    await delay(400);
  }
  const mint = await createMint(local,payer,payer.publicKey,null,6);
  const grant = 100n*UNIT, refs = grantAccounts(mint,buyer.publicKey);
  const vault = await getOrCreateAssociatedTokenAccount(local,payer,mint,refs.config,true);
  const round = addresses(payer.publicKey,mint,1), ix = instructions(local);
  let nonce = 0;
  function send(signer, ...steps) {
    const tx = new Transaction().add(ComputeBudgetProgram.setComputeUnitLimit({units:240_000 + nonce++}), ...steps);
    return sendAndConfirmTransaction(local,tx,[signer],{commitment:'confirmed'});
  }
  const clock = await local.getBlockTime(await local.getSlot());
  await send(payer, configureGrant(mint,payer.publicKey,grant), await ix.open(round,payer.publicKey,TREASURY,1,clock+1800,TIERS),
    ...[buyer,other].map(w => SystemProgram.transfer({fromPubkey:payer.publicKey,toPubkey:w.publicKey,lamports:40_000_000})));
  await mintToChecked(local,payer,mint,vault.address,payer,grant,6);

  await t.test('첫 수령은 본인 계정에 100 USDC를 지급하고 기록을 남긴다', async () => {
    await send(buyer,...claimGrant(mint,buyer.publicKey,grant));
    assert.equal((await getAccount(local,refs.destination)).amount, grant);
    assert((await local.getAccountInfo(refs.receipt)).owner.equals(dispenserId));
  });
  await t.test('같은 지갑의 두 번째 수령은 거절한다', async () => {
    await assert.rejects(send(buyer,...claimGrant(mint,buyer.publicKey,grant)), /custom program error: 0x1\b/i);
    assert.equal((await getAccount(local,refs.destination)).amount, grant);
  });
  await t.test('잔고 부족이면 수령 기록과 토큰 계정도 만들어지지 않는다', async () => {
    await assert.rejects(send(other,...claimGrant(mint,other.publicKey,grant)), /custom program error: 0x2\b/i);
    const next = grantAccounts(mint,other.publicKey);
    assert.deepEqual(await local.getMultipleAccountsInfo([next.receipt,next.destination]),[null,null]);
  });
  await t.test('수령한 지갑이 1대를 주문해 공동주문 금고에 100 USDC가 들어간다', async () => {
    await send(buyer,await ix.deposit(round,buyer.publicKey,1));
    assert.equal((await getAccount(local,round.vault)).amount,grant);
    assert.equal((await getAccount(local,refs.destination)).amount,0n);
    assert.equal((await ix.program.account.round.fetch(round.round)).total.toNumber(),1);
  });
  await t.test('지급량 변경은 발행 지갑만 할 수 있고 기존 수령 기록은 유지된다', async () => {
    const nextAmount = grant / 2n;
    await assert.rejects(send(other,configureGrant(mint,other.publicKey,nextAmount,true)), /illegal owner|Provided owner is not allowed/i);
    await send(payer,configureGrant(mint,payer.publicKey,nextAmount,true));
    assert.equal((await local.getAccountInfo(refs.config)).data.readBigUInt64LE(),nextAmount);
    await assert.rejects(send(buyer,...claimGrant(mint,buyer.publicKey,nextAmount)), /custom program error: 0x1\b/i);
  });
});
