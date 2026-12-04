import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { localPort } from '../lib/local-rpc.mjs';
import { programId } from '../lib/program.mjs';
import { key } from '../lib/keys.mjs';

const binary = 'target/deploy/group_order.so';
if (!existsSync(binary)) throw new Error('anchor build를 먼저 실행하세요.');
const owner = key('deployer').publicKey.toBase58();
const child = spawnSync('solana-test-validator', [
  '--ledger','keys/local-ledger','--bind-address','127.0.0.1','--rpc-port',String(localPort),
  '--faucet-port',String(localPort+2),'--gossip-port',String(localPort+3),
  '--dynamic-port-range',(localPort+3)+'-'+(localPort+40),'--limit-ledger-size','10000000','--mint',owner,
  '--upgradeable-program',programId.toBase58(),binary,owner,'--quiet'
], { stdio:'inherit' });
if (child.error) throw child.error;
process.exitCode = child.status ?? 1;
