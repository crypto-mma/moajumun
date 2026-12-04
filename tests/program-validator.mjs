import assert from 'node:assert/strict';
import test from 'node:test';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { ComputeBudgetProgram, Connection, Keypair, PublicKey, SystemProgram, Transaction, sendAndConfirmTransaction } from '@solana/web3.js';
import { MINT_SIZE, MintLayout, TOKEN_PROGRAM_ID, createMint, getAccount, getOrCreateAssociatedTokenAccount, mintToChecked } from '@solana/spl-token';
import { key } from '../lib/keys.mjs';
import { addresses, ata, instructions, programId, TIERS, TREASURY, UNIT } from '../lib/program.mjs';

// Runs the deployable SBPFv3 build, which LiteSVM cannot load, on a local Agave validator.
// GROUP_ORDER_SO picks the binary. GROUP_ORDER_RULES=before-2026-12-08 expects the earlier
// open_round rules (any fee terms, no freezable mint) to check a rebuild of the previous program.
const binary = process.env.GROUP_ORDER_SO ?? 'target/deploy/group_order.so';
const legacy = process.env.GROUP_ORDER_RULES === 'before-2026-12-08';
const CIRCLE_DEVNET_USDC = new PublicKey('4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU');

test('공동주문 전체 흐름 · 독립 로컬 검증기 · ' + binary, { timeout: 180_000 }, async t => {
  await mkdir('keys', { recursive: true, mode: 0o700 });
  const ledger = await mkdtemp('keys/program-validator-');
  const payer = key('deployer'), alice = key('test-alice'), bob = key('test-bob'), outsider = key('test-fee');
  // A classic mint with a freeze authority at Circle's devnet address; payer can mint.
  const circle = Buffer.alloc(MINT_SIZE);
  MintLayout.encode({ mintAuthorityOption: 1, mintAuthority: payer.publicKey, supply: 0n, decimals: 6,
    isInitialized: true, freezeAuthorityOption: 1, freezeAuthority: outsider.publicKey }, circle);
  const circleFile = ledger + '-circle.json';
  await writeFile(circleFile, JSON.stringify({ pubkey: CIRCLE_DEVNET_USDC.toBase58(), account: { lamports: 1_461_600,
    data: [circle.toString('base64'), 'base64'], owner: TOKEN_PROGRAM_ID.toBase58(), executable: false, rentEpoch: 0, space: MINT_SIZE } }));
  const port = Number(process.env.PROGRAM_TEST_PORT ?? 27771);
  const local = new Connection('http://127.0.0.1:' + port, 'confirmed');
  const validator = spawn('solana-test-validator', ['--quiet', '--ledger', ledger, '--bind-address', '127.0.0.1',
    '--rpc-port', String(port), '--faucet-port', String(port + 2), '--gossip-port', String(port + 3),
    '--dynamic-port-range', (port + 4) + '-' + (port + 40), '--mint', payer.publicKey.toBase58(),
    '--bpf-program', programId.toBase58(), binary, '--account', CIRCLE_DEVNET_USDC.toBase58(), circleFile], { stdio: 'ignore' });
  const exited = once(validator, 'exit');
  t.after(async () => {
    await delay(1200);
    validator.kill('SIGTERM');
    await exited;
    await rm(ledger, { recursive: true, force: true });
    await rm(circleFile, { force: true });
  });
  for (let i = 0; ; i++) {
    assert(validator.exitCode === null && i < 80, '검증기 시작 실패: 포트와 프로그램 빌드를 확인하세요.');
    try { if (await local.getSlot() >= 5 && await local.getBalance(payer.publicKey) > 0) break; } catch { /* starting up */ }
    await delay(400);
  }
  const ix = instructions(local);
  let nonce = 0;
  async function send(signer, ...steps) {
    const tx = new Transaction().add(ComputeBudgetProgram.setComputeUnitLimit({ units: 300_000 + nonce++ }), ...steps);
    try { return await sendAndConfirmTransaction(local, tx, [signer], { commitment: 'confirmed' }); }
    catch (e) { throw new Error((e.logs ?? e.transactionLogs ?? []).join('\n') + '\n' + e.message); }
  }
  const balance = async address => (await getAccount(local, address)).amount;
  const mint = await createMint(local, payer, payer.publicKey, null, 6);
  for (const w of [payer, alice, bob, { publicKey: TREASURY }]) await getOrCreateAssociatedTokenAccount(local, payer, mint, w.publicKey);
  await send(payer, ...[alice, bob].map(w => SystemProgram.transfer({ fromPubkey: payer.publicKey, toPubkey: w.publicKey, lamports: 50_000_000 })));
  for (const w of [alice, bob]) await mintToChecked(local, payer, mint, ata(w.publicKey, mint), payer, 5_000n * UNIT, 6);
  const success = addresses(payer.publicKey, mint, 1), failure = addresses(payer.publicKey, mint, 2);
  const deadline = (await local.getBlockTime(await local.getSlot())) + 25;
  await send(payer, await ix.open(success, payer.publicKey, TREASURY, 1, deadline, TIERS),
    await ix.open(failure, payer.publicKey, TREASURY, 2, deadline, TIERS));

  await t.test(legacy ? '이전 규칙: 다른 수수료 조건으로도 개설' : '수수료 1%와 고정 금고 외 개설 거절', async () => {
    const odd = addresses(payer.publicKey, mint, 3), stranger = addresses(payer.publicKey, mint, 4);
    if (legacy) {
      await send(payer, await ix.open(odd, payer.publicKey, outsider.publicKey, 3, deadline + 600, TIERS, 50, 250));
      assert.equal((await ix.program.account.round.fetch(odd.round)).feeBps, 250);
      return;
    }
    await assert.rejects(send(payer, await ix.open(odd, payer.publicKey, TREASURY, 3, deadline + 600, TIERS, 50, 250)), /FeeRate/);
    await assert.rejects(send(payer, await ix.open(stranger, payer.publicKey, outsider.publicKey, 4, deadline + 600, TIERS)), /FeeRecipient/);
  });
  await t.test(legacy ? '이전 규칙: 동결 권한 mint 거절' : '동결 권한이 있는 Circle devnet USDC로 개설과 예치', async () => {
    const r = addresses(payer.publicKey, CIRCLE_DEVNET_USDC, 5);
    const open = async () => send(payer, await ix.open(r, payer.publicKey, TREASURY, 5, deadline + 600, TIERS));
    if (legacy) return assert.rejects(open(), /InvalidTerms/);
    await open();
    const source = await getOrCreateAssociatedTokenAccount(local, payer, CIRCLE_DEVNET_USDC, alice.publicKey);
    await mintToChecked(local, payer, CIRCLE_DEVNET_USDC, source.address, payer, 100n * UNIT, 6);
    await send(alice, await ix.deposit(r, alice.publicKey, 1));
    assert.equal(await balance(r.vault), 100n * UNIT);
  });
  await t.test('예치: 성사 회차 1+19대, 미달 회차 4+5대', async () => {
    await send(alice, await ix.deposit(success, alice.publicKey, 1));
    await send(bob, await ix.deposit(success, bob.publicKey, 19));
    await send(alice, await ix.deposit(failure, alice.publicKey, 4));
    await send(bob, await ix.deposit(failure, bob.publicKey, 5));
    assert.equal(await balance(success.vault), 2_000n * UNIT);
    assert.equal(await balance(failure.vault), 900n * UNIT);
  });
  while ((await local.getBlockTime(await local.getSlot())) < deadline + 1) await delay(1000);
  await t.test('성사 정산 1,584 / 16, 차액 20 + 380 청구 후 금고 0', async () => {
    await send(bob, await ix.settle(success, payer.publicKey, TREASURY));
    assert.equal(await balance(ata(payer.publicKey, mint)), 1_584n * UNIT);
    assert.equal(await balance(ata(TREASURY, mint)), 16n * UNIT);
    const before = [await balance(ata(alice.publicKey, mint)), await balance(ata(bob.publicKey, mint))];
    await send(alice, await ix.payout('claimDifference', success, alice.publicKey));
    await send(bob, await ix.payout('claimDifference', success, bob.publicKey));
    assert.deepEqual([await balance(ata(alice.publicKey, mint)) - before[0], await balance(ata(bob.publicKey, mint)) - before[1]], [20n * UNIT, 380n * UNIT]);
    assert.equal(await balance(success.vault), 0n);
  });
  await t.test('미달 회차 전액 환불 400 + 500, 금고 0', async () => {
    const before = [await balance(ata(alice.publicKey, mint)), await balance(ata(bob.publicKey, mint))];
    await send(alice, await ix.payout('refund', failure, alice.publicKey));
    await send(bob, await ix.payout('refund', failure, bob.publicKey));
    assert.deepEqual([await balance(ata(alice.publicKey, mint)) - before[0], await balance(ata(bob.publicKey, mint)) - before[1]], [400n * UNIT, 500n * UNIT]);
    assert.equal(await balance(failure.vault), 0n);
  });
});
