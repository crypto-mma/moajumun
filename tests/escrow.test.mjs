import test from 'node:test';
import assert from 'node:assert/strict';
import { FailedTransactionMetadata, LiteSVM } from 'litesvm';
import { PublicKey, SystemProgram, Transaction } from '@solana/web3.js';
import {
  TOKEN_PROGRAM_ID, MINT_SIZE, AccountLayout, MintLayout, createInitializeMint2Instruction, createMintToInstruction,
  createAssociatedTokenAccountIdempotentInstruction, createTransferInstruction
} from '@solana/spl-token';
import { addresses, ata, bn, instructions, orderAddress, payoutSteps, programId, UNIT, TIERS, TREASURY } from '../lib/program.mjs';
import { key } from '../lib/keys.mjs';

const seller = key('test-seller'), alice = key('test-alice'), bob = key('test-bob');
// New rounds must pay the program's treasury; test-fee stands in for any other wallet.
const fee = { publicKey: TREASURY }, outsider = key('test-fee');
const CIRCLE_DEVNET_USDC = new PublicKey('4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU');
const mintKey = key('test-mint'), mint = mintKey.publicKey;
const ix = instructions({});
const deadline = 5_000;

async function fixture({ open = true, cap = 50, payees = true } = {}) {
  const vm = new LiteSVM();
  vm.addProgramFromFile(programId, 'target/deploy/group_order.so');
  for (const k of [seller, fee, alice, bob]) vm.airdrop(k.publicKey, 10_000_000_000n);
  const round = addresses(seller.publicKey, mint, 1);
  function clock(t) { const c = vm.getClock(); c.unixTimestamp = BigInt(t); vm.setClock(c); }
  async function send(payer, builder, extra = []) {
    vm.expireBlockhash();
    const draft = await builder;
    const tx = new Transaction({ feePayer: payer.publicKey, recentBlockhash: vm.latestBlockhash() })
      .add(...(Array.isArray(draft) ? draft : [draft]));
    tx.sign(payer, ...extra);
    const result = vm.sendTransaction(tx);
    if (result instanceof FailedTransactionMetadata) throw new Error(result.meta().logs().join('\n') + '\n' + result.err());
  }
  clock(deadline - 2);
  await send(seller, [
    SystemProgram.createAccount({ fromPubkey: seller.publicKey, newAccountPubkey: mint, space: MINT_SIZE,
      lamports: Number(vm.minimumBalanceForRentExemption(BigInt(MINT_SIZE))), programId: TOKEN_PROGRAM_ID }),
    createInitializeMint2Instruction(mint, 6, seller.publicKey, null)
  ], [mintKey]);
  for (const k of payees ? [seller, fee, alice, bob] : [alice, bob]) {
    const account = ata(k.publicKey, mint);
    await send(seller, createAssociatedTokenAccountIdempotentInstruction(seller.publicKey, account, k.publicKey, mint));
    if ([alice, bob].includes(k)) await send(seller, createMintToInstruction(mint, account, seller.publicKey, 5_000n * UNIT));
  }
  const openRound = (tiers = TIERS, capacity = cap, { feeOwner = fee.publicKey, feeBps } = {}) =>
    send(seller, ix.open(round, seller.publicKey, feeOwner, 1, deadline, tiers, capacity, feeBps));
  if (open) await openRound();
  const raw = addr => Buffer.from(vm.getAccount(addr).data);
  const balance = addr => AccountLayout.decode(raw(addr)).amount;
  return { vm, round, clock, send, openRound, balance,
    funds: k => balance(ata(k.publicKey, mint)), vault: () => balance(round.vault),
    state: () => ix.program.coder.accounts.decode('round', raw(round.round)),
    order: k => ix.program.coder.accounts.decode('order', raw(orderAddress(round.round, k.publicKey))),
    deposit: (k, qty) => send(k, ix.deposit(round, k.publicKey, qty)),
    settle: (payer = bob) => send(payer, ix.settle(round, seller.publicKey, fee.publicKey)),
    pay: (method, k, overrides) => send(k, ix.payout(method, round, k.publicKey, overrides))
  };
}

async function funded(qty = 20) {
  const f = await fixture();
  await f.deposit(alice, 1); await f.deposit(bob, qty - 1);
  f.clock(deadline);
  return f;
}

test('20대 정산과 모든 차액 청구 후 1,584 / 16 / 400, 금고 0', async () => {
  const f = await funded();
  assert.equal(f.vault(), 2000n * UNIT);
  await f.settle();
  assert.equal(f.funds(seller), 1584n * UNIT); assert.equal(f.funds(fee), 16n * UNIT);
  assert.equal(f.vault(), 400n * UNIT);
  const before = [f.funds(alice), f.funds(bob)];
  await f.pay('claimDifference', alice); await f.pay('claimDifference', bob);
  assert.deepEqual([f.funds(alice)-before[0], f.funds(bob)-before[1]], [20n*UNIT,380n*UNIT]);
  assert.equal(f.vault(), 0n);
});

test('9대 구매자 전액 반환, 판매사 서명 및 판매사·수수료 입금 없음', async () => {
  const f = await fixture();
  await f.deposit(alice, 4); await f.deposit(bob, 5);
  assert.equal(f.vault(), 900n * UNIT);
  f.clock(deadline);
  await f.pay('refund', alice); await f.pay('refund', bob);
  assert.deepEqual([f.funds(alice),f.funds(bob)], [5000n*UNIT,5000n*UNIT]);
  assert.deepEqual([f.vault(),f.funds(seller),f.funds(fee)], [0n,0n,0n]);
  await assert.rejects(f.pay('refund', bob), /AlreadyPaid/);
});

test('판매사 직접 인출·마감 전 settle/refund 거절', async () => {
  const f = await fixture(); await f.deposit(alice, 1);
  await assert.rejects(f.send(seller, createTransferInstruction(f.round.vault, ata(seller.publicKey, mint), seller.publicKey, UNIT)), /owner does not match|OwnerMismatch/i);
  await assert.rejects(f.settle(seller), /TooEarly/);
  await assert.rejects(f.pay('refund', alice), /TooEarly/);
  assert.equal(f.vault(), 100n*UNIT);
});

test('마감 1초 전 예치 성공, 정확히 마감 및 1초 뒤 예치 거절', async () => {
  const f = await fixture(); f.clock(deadline-1); await f.deposit(alice, 1);
  f.clock(deadline); await assert.rejects(f.deposit(alice, 1), /Closed/);
  f.clock(deadline+1); await assert.rejects(f.deposit(alice, 1), /Closed/);
  assert.equal(f.vault(),100n*UNIT);
});

test('성사 회차의 refund 및 두 번째 settle 거절', async () => {
  const f = await funded(); await assert.rejects(f.pay('refund', bob), /Funded/);
  await f.settle(); await assert.rejects(f.settle(), /WrongState/);
});
test('미달 회차의 settle 거절', async () => {
  const f = await funded(9); await assert.rejects(f.settle(), /BelowMinimum/);
});
test('정산 전 및 중복 차액 청구 거절', async () => {
  const f = await funded(); await assert.rejects(f.pay('claimDifference', alice), /WrongState/);
  await f.settle(); await f.pay('claimDifference', alice);
  await assert.rejects(f.pay('claimDifference', alice), /AlreadyPaid/);
});
test('다른 사람 주문 또는 구매자 외 수취 계정 거절', async () => {
  const f = await funded(); await f.settle();
  await assert.rejects(f.pay('claimDifference', bob, { order: orderAddress(f.round.round, alice.publicKey) }), /ConstraintSeeds|ConstraintHasOne/);
  await assert.rejects(f.pay('claimDifference', alice, { destination: ata(bob.publicKey, mint) }), /ConstraintTokenOwner/);
  assert.equal(f.vault(), 400n*UNIT);
});
test('같은 지갑 두 예치의 수량과 차액을 합산', async () => {
  const f = await fixture(); await f.deposit(alice, 8); await f.deposit(alice, 12);
  assert.equal(f.order(alice).quantity.toString(), '20');
  f.clock(deadline); await f.settle(); await f.pay('claimDifference', alice);
  assert.equal(f.funds(alice), 3400n*UNIT); assert.equal(f.vault(), 0n);
});
test('최대 수량 초과와 수량 0 거절', async () => {
  const f = await fixture({ cap: 20 }); await f.deposit(alice, 19);
  await assert.rejects(f.deposit(bob, 2), /Capacity/);
  await assert.rejects(f.deposit(bob, 0), /Capacity/);
  assert.equal(f.vault(), 1900n*UNIT);
});
for (const [label, pairs] of [['빈 목록', []], ['수량 내림차순', [[20,100],[10,80]]], ['단가 오름차순', [[10,80],[20,100]]]]) {
  test('잘못된 구간 거절 · '+label, async () => {
    const f = await fixture({ open: false });
    await assert.rejects(f.openRound(pairs.map(([n,p]) => ({ minimum: bn(n), price: bn(BigInt(p)*UNIT) }))), /InvalidTiers/);
  });
}
test('19대는 최종 단가 100, 차액 0', async () => {
  const f = await funded(19); await f.settle();
  assert.equal(BigInt(f.state().finalPrice.toString()),100n*UNIT);
  await f.pay('claimDifference', alice); await f.pay('claimDifference', bob);
  assert.equal(f.vault(), 0n); assert.equal(f.state().returned.toString(),'0');
});

for (const bps of [0, 99, 101, 200]) {
  test('수수료율 1% 외 회차 개설 거절 · '+bps+' bps', async () => {
    const f = await fixture({ open: false });
    await assert.rejects(f.openRound(TIERS, 50, { feeBps: bps }), /FeeRate/);
  });
}
test('수수료 수취인이 프로그램 금고가 아니면 회차 개설 거절', async () => {
  const f = await fixture({ open: false });
  await assert.rejects(f.openRound(TIERS, 50, { feeOwner: outsider.publicKey }), /FeeRecipient/);
  await assert.rejects(f.openRound(TIERS, 50, { feeOwner: seller.publicKey }), /FeeRecipient/);
  await f.openRound();
  assert.equal(f.state().feeBps, 100); assert.ok(f.state().feeOwner.equals(TREASURY));
});

// Places a classic SPL mint with a freeze authority at any address, as Circle's USDC has.
function freezableMint(vm, address) {
  const data = Buffer.alloc(MINT_SIZE);
  MintLayout.encode({ mintAuthorityOption: 1, mintAuthority: seller.publicKey, supply: 0n, decimals: 6,
    isInitialized: true, freezeAuthorityOption: 1, freezeAuthority: outsider.publicKey }, data);
  vm.setAccount(address, { lamports: Number(vm.minimumBalanceForRentExemption(BigInt(MINT_SIZE))),
    data, owner: TOKEN_PROGRAM_ID, executable: false });
}
async function openWithMint(address) {
  const f = await fixture({ open: false });
  freezableMint(f.vm, address);
  const r = addresses(seller.publicKey, address, 1);
  const open = () => f.send(seller, ix.open(r, seller.publicKey, TREASURY, 1, deadline));
  return { f, r, open };
}
test('동결 권한이 있어도 허용 목록의 Circle devnet USDC로 개설하고 예치', async () => {
  const { f, r, open } = await openWithMint(CIRCLE_DEVNET_USDC);
  await open();
  const source = ata(alice.publicKey, CIRCLE_DEVNET_USDC);
  await f.send(seller, [createAssociatedTokenAccountIdempotentInstruction(seller.publicKey, source, alice.publicKey, CIRCLE_DEVNET_USDC),
    createMintToInstruction(CIRCLE_DEVNET_USDC, source, seller.publicKey, 100n * UNIT)]);
  await f.send(alice, ix.deposit(r, alice.publicKey, 1));
  assert.equal(f.balance(r.vault), 100n * UNIT);
});
test('허용 목록 밖의 동결 권한 mint는 계속 거절', async () => {
  // The fixture's own test mint, rewritten with a freeze authority.
  const { open } = await openWithMint(mint);
  await assert.rejects(open(), /FreezableMint/);
});

test('판매사 없이 구매자 혼자 정산: 없는 판매사·수수료 토큰 계정을 만들고 차액까지 청구', async () => {
  const f = await fixture({ payees: false });
  await f.deposit(alice, 1); await f.deposit(bob, 19); f.clock(deadline);
  const exists = async address => Boolean(f.vm.getAccount(address));
  const steps = await payoutSteps(ix, 'settle', f.round, f.state(), alice.publicKey, exists);
  assert.equal(steps.length, 3);
  await f.send(alice, steps);
  assert.equal(f.funds(seller), 1584n * UNIT); assert.equal(f.funds(fee), 16n * UNIT);
  await f.send(alice, await payoutSteps(ix, 'claim', f.round, f.state(), alice.publicKey, exists));
  assert.equal(f.vault(), 380n * UNIT);
});
