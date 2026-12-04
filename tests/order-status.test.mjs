import test from 'node:test';
import assert from 'node:assert/strict';
import { canDeposit, formatAmount, orderStatus } from '../lib/order-status.mjs';

const U = 1_000_000n;
const round = (over = {}) => ({ total: 20n, cap: 20n, deadline: 100n, minimum: 10n,
  initialPrice: 100n * U, finalPrice: 80n * U, settled: true, ...over });

test('a settled round offers the first buyer the price difference once', () => {
  const open = orderStatus(round(), { quantity: 1n, paid: false }, 100n);
  assert.equal(open.action, 'claimDifference');
  assert.equal(formatAmount(open.back), '20');
  assert.equal(formatAmount(open.escrow), '100');
  const paid = orderStatus(round(), { quantity: 19n, paid: true }, 200n);
  assert.deepEqual([paid.phase, paid.action, formatAmount(paid.back)], ['claimed', null, '380']);
});

test('a round short of the minimum returns the whole deposit after the deadline', () => {
  const r = round({ total: 9n, settled: false, finalPrice: 0n });
  const before = orderStatus(r, { quantity: 9n, paid: false }, 99n);
  assert.deepEqual([before.phase, before.action], ['open', null]);
  const after = orderStatus(r, { quantity: 9n, paid: false }, 100n);
  assert.deepEqual([after.phase, after.action, formatAmount(after.back)], ['refund', 'refund', '900']);
  assert.equal(orderStatus(r, { quantity: 9n, paid: true }, 100n).phase, 'refunded');
});

test('a funded round waits for settlement and a wallet without an order has nothing to do', () => {
  assert.deepEqual(orderStatus(round({ settled: false, finalPrice: 0n }), { quantity: 1n, paid: false }, 100n).action, null);
  assert.equal(orderStatus(round({ settled: false }), { quantity: 1n, paid: false }, 100n).phase, 'settling');
  assert.equal(orderStatus(round(), null, 100n).phase, 'none');
});

test('deposits close at the deadline or the cap', () => {
  assert.equal(canDeposit(round({ total: 19n }), 99n), true);
  assert.equal(canDeposit(round({ total: 20n }), 99n), false);
  assert.equal(canDeposit(round({ total: 19n }), 100n), false);
  assert.equal(formatAmount(1_584n * U), '1,584');
  assert.equal(formatAmount(1_500_000n), '1.5');
});
