import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Keypair } from '@solana/web3.js';

export const keyDir = resolve('keys');
export function key(name) {
  if (!/^[a-z0-9-]+$/.test(name)) throw new Error('잘못된 키 이름');
  mkdirSync(keyDir, { recursive: true, mode: 0o700 });
  const path = resolve(keyDir, name + '.json');
  try {
    return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(path, 'utf8'))));
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
  }
  const pair = Keypair.generate();
  writeFileSync(path, JSON.stringify([...pair.secretKey]), { mode: 0o600, flag: 'wx' });
  return pair;
}
