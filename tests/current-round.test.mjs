import test from 'node:test';
import assert from 'node:assert/strict';
import { PublicKey, SYSVAR_CLOCK_PUBKEY } from '@solana/web3.js';
import { roundAccounts } from '../lib/round-addresses.mjs';
import { pickCurrent, readCurrent, roundView } from '../lib/current-round.mjs';

const U = 1_000_000n;
const tiers = [{ minimum: 10n, price: 100n * U }, { minimum: 20n, price: 80n * U }];
const round = (over = {}) => ({ address: 'A', id: '1', vault: 'V', deadline: 1000n, state: 'open',
  total: 12n, cap: 50n, feeBps: 100, tiers, ...over });

test('the configured round wins while it takes orders', () => {
  const rounds = [round({ address: 'old', id: '1' }), round({ address: 'cfg', id: '5' }), round({ address: 'new', id: '9' })];
  assert.equal(pickCurrent(rounds, 999n, 'cfg').address, 'cfg');
});

test('a closed or settled configured round falls back to the newest open round', () => {
  const rounds = [round({ address: 'cfg', id: '5', deadline: 500n }), round({ address: 'b', id: '7' }),
    round({ address: 'c', id: '20261203' }), round({ address: 'd', id: '99999999', state: 'settled' })];
  assert.equal(pickCurrent(rounds, 600n, 'cfg').address, 'c');
});

test('no open round means no current round, never an invented one', () => {
  const rounds = [round({ deadline: 100n }), round({ state: 'failed' })];
  assert.equal(pickCurrent(rounds, 100n, 'A'), null);
  assert.equal(pickCurrent([], 0n, null), null);
});

test('the order column reads 12 of 50 with the 20-unit price eight units away', () => {
  const v = roundView(round({ vaultBalance: 1200n * U }), 999n);
  assert.deepEqual([v.total, v.cap, v.left, v.minimum, v.funded, v.full], [12, 50, 38, 10, true, false]);
  assert.deepEqual([v.deposit, v.price, v.vaultBalance], ['100', '100', '1,200']);
  assert.deepEqual(v.next, { minimum: 20, price: '80', need: 8, back: '20' });
  const top = roundView(round({ total: 50n }), 999n);
  assert.deepEqual([top.price, top.next, top.full], ['80', null, true]);
  assert.equal(roundView(round({ total: 9n }), 999n).funded, false);
  assert.equal(roundView(round(), 1000n).closed, true);
});

test('a pinned filming round never switches to the public round at its deadline', async () => {
  const seller = PublicKey.default, mint = SYSVAR_CLOCK_PUBKEY, programId = PublicKey.default;
  const refs = roundAccounts(programId, seller, mint, '1');
  const clock = Buffer.alloc(40);
  clock.writeBigInt64LE(1000n, 32);
  const connection = { getAccountInfo: async key => {
    assert(key.equals(SYSVAR_CLOCK_PUBKEY));
    return { data:clock };
  } };
  const accounts = {
    async fetchNullable(key) {
      assert(key.equals(refs.round));
      return { ...round(), seller, mint, state:{open:{}}, vault:refs.vault };
    },
    all() { assert.fail('filming must never enumerate other order targets'); }
  };
  const session = { people:{seller:seller.toBase58()}, mint:mint.toBase58() };
  const result = await readCurrent(connection, {programId, account:{round:accounts}}, session, refs.round.toBase58(), 'finalized', true);
  assert.deepEqual(result, {now:1000, round:null});
});
