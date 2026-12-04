import { PublicKey } from '@solana/web3.js';
import { AccountLayout, TOKEN_PROGRAM_ID } from '@solana/spl-token';
import { roundAccounts } from './round-addresses.mjs';
import { formatAmount } from './order-status.mjs';

// The round the first screen sells: the configured one while it takes orders,
// else the open round with the highest id among the trusted seller's rounds.
// rounds: [{ address, id, deadline, state, total, cap }] with plain numbers or BigInt.
export function pickCurrent(rounds, now, configured) {
  const open = rounds.filter(r => r.state === 'open' && BigInt(now) < BigInt(r.deadline));
  const chosen = open.find(r => r.address === configured);
  if (chosen) return chosen;
  return open.sort((a,b) => (BigInt(b.id) > BigInt(a.id) ? 1 : BigInt(b.id) < BigInt(a.id) ? -1 : 0))[0] ?? null;
}

// What the order column shows for one open round, from raw on-chain units.
export function roundView(r, now, decimals = 6) {
  const total = BigInt(r.total), cap = BigInt(r.cap);
  const tiers = r.tiers.map(t => ({ minimum: BigInt(t.minimum), price: BigInt(t.price) }));
  const reached = tiers.filter(t => t.minimum <= total).at(-1);
  const next = tiers.find(t => t.minimum > total) ?? null;
  const initial = tiers[0].price;
  const fmt = v => formatAmount(v, decimals);
  return {
    address: r.address, id: String(r.id), vault: r.vault, deadline: Number(r.deadline),
    total: Number(total), cap: Number(cap), left: Number(cap - total), full: total >= cap,
    minimum: Number(tiers[0].minimum), funded: Boolean(reached),
    deposit: fmt(initial), depositUnits: String(initial), price: fmt(reached?.price ?? initial),
    tiers: tiers.map(t => ({ minimum: Number(t.minimum), price: fmt(t.price) })),
    next: next && { minimum: Number(next.minimum), price: fmt(next.price), need: Number(next.minimum - total),
      back: fmt(initial - next.price) },
    feeBps: r.feeBps, closed: BigInt(now) >= BigInt(r.deadline),
    vaultBalance: r.vaultBalance === undefined ? null : fmt(r.vaultBalance),
  };
}

const stateName = s => Object.keys(s)[0].toLowerCase();

// Reads the configured round and every round of the session's seller and mint from devnet.
export async function readCurrent(connection, program, session, configured, commitment = 'finalized', pinned = false) {
  const seller = new PublicKey(session.people.seller), mint = new PublicKey(session.mint);
  const [all, clock] = await Promise.all([
    pinned ? program.account.round.fetchNullable(new PublicKey(configured),commitment).then(account => account ? [{ publicKey:new PublicKey(configured), account }] : [])
      : program.account.round.all([{ memcmp: { offset: 8, bytes: seller.toBase58() } }]),
    connection.getAccountInfo(new PublicKey('SysvarC1ock11111111111111111111111111111111'), commitment),
  ]);
  const now = clock.data.readBigInt64LE(32);
  const rounds = all.filter(({ publicKey, account }) => account.mint.equals(mint) && account.seller.equals(seller)
    && roundAccounts(program.programId, seller, mint, account.id.toString()).round.equals(publicKey))
    .map(({ publicKey, account }) => ({ address: publicKey.toBase58(), id: account.id.toString(), vault: account.vault.toBase58(),
      deadline: account.deadline.toString(), state: stateName(account.state), total: account.total.toString(),
      cap: account.cap.toString(), feeBps: account.feeBps,
      tiers: account.tiers.map(t => ({ minimum: t.minimum.toString(), price: t.price.toString() })) }));
  const current = pickCurrent(rounds, now, configured);
  if (!current) return { now: Number(now), round: null };
  const vault = await connection.getAccountInfo(new PublicKey(current.vault), commitment);
  if (!vault?.owner.equals(TOKEN_PROGRAM_ID)) throw new Error('금고를 읽을 수 없습니다.');
  const vaultBalance = AccountLayout.decode(vault.data).amount;
  return { now: Number(now), round: roundView({ ...current, vaultBalance }, now) };
}
