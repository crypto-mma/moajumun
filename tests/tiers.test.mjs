import test from 'node:test';
import assert from 'node:assert/strict';
import { addresses, bn, instructions, tierCliffs, TIERS, UNIT } from '../lib/program.mjs';
import { Keypair } from '@solana/web3.js';

const tiers = pairs => pairs.map(([minimum, price]) => ({ minimum: bn(minimum), price: bn(BigInt(price) * UNIT) }));

test('데모 단가표는 20대에서 총매출이 1,900에서 1,600으로 줄어 경고 대상', () => {
  assert.deepEqual(tierCliffs(TIERS), [{ minimum: 20n, before: 1900n * UNIT, after: 1600n * UNIT }]);
});
test('3대 8 USDC는 2대 10 USDC보다 총액이 커서 경고하지 않음, 같으면 경고하지 않음', () => {
  assert.deepEqual(tierCliffs(tiers([[2, 10], [3, 8]])), []);
  assert.deepEqual(tierCliffs(tiers([[4, 10], [5, 8]])), []);
  assert.equal(tierCliffs(tiers([[2, 10], [3, 8], [10, 2]])).length, 1);
});
test('회차 개설 도구는 경고만 출력하고 명령은 그대로 만든다', async () => {
  const notes = [], warn = console.warn;
  console.warn = note => notes.push(note);
  try {
    const seller = Keypair.generate().publicKey, mint = Keypair.generate().publicKey;
    const ix = await instructions({}).open(addresses(seller, mint, 1), seller, seller, 1, 100, TIERS);
    assert.ok(ix.data.length > 0);
  } finally { console.warn = warn; }
  assert.equal(notes.length, 1); assert.match(notes[0], /20대가 되면 총매출이/);
});
