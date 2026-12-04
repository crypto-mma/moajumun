// What one buyer can do with one order, from the round and order accounts and the chain clock.
// Plain BigInt in, plain values out, so the page and the tests share one rule.
// round: { total, deadline, minimum, initialPrice, finalPrice, settled }, order: { quantity, paid } or null.
export function orderStatus(round, order, now) {
  const quantity = order ? BigInt(order.quantity) : 0n;
  const closed = BigInt(now) >= BigInt(round.deadline);
  const funded = BigInt(round.total) >= BigInt(round.minimum);
  const initial = BigInt(round.initialPrice);
  const escrow = quantity * initial;
  if (!order) return { phase: 'none', quantity, escrow, back: 0n, action: null };
  if (!closed) return { phase: 'open', quantity, escrow, back: 0n, action: null };
  if (!funded) {
    return { phase: order.paid ? 'refunded' : 'refund', quantity, escrow, back: escrow,
      action: order.paid ? null : 'refund' };
  }
  if (!round.settled) return { phase: 'settling', quantity, escrow, back: 0n, action: null };
  const back = quantity * (initial - BigInt(round.finalPrice));
  if (order.paid) return { phase: 'claimed', quantity, escrow, back, action: null };
  return { phase: back > 0n ? 'claim' : 'claimed', quantity, escrow, back, action: back > 0n ? 'claimDifference' : null };
}

// Deposits stay open until the deadline and the cap.
export function canDeposit(round, now) {
  return BigInt(now) < BigInt(round.deadline) && BigInt(round.total) < BigInt(round.cap);
}

export function formatAmount(raw, decimals = 6) {
  const n = BigInt(raw), unit = 10n ** BigInt(decimals);
  const frac = (n % unit).toString().padStart(decimals, '0').replace(/0+$/, '');
  return (n / unit).toLocaleString('en-US') + (frac ? '.' + frac : '');
}
