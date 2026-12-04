import { readFileSync } from 'node:fs';
import { Connection, PublicKey, Transaction, sendAndConfirmTransaction } from '@solana/web3.js';
import { createAssociatedTokenAccountIdempotentInstruction, createMintToCheckedInstruction, getMint } from '@solana/spl-token';
import { configureGrant, dispenserId, grantAccounts } from '../lib/dispenser.mjs';
import { key } from '../lib/keys.mjs';

// The mint authority runs this locally. Supplying a stock count is only valid on first setup.
const [amountText, countText, ...extra] = process.argv.slice(2);
const positive = n => /^[1-9]\d*$/.test(n);
if (!positive(amountText) || (countText !== undefined && !positive(countText)) || extra.length)
  throw Error('사용법: node scripts/configure-dispenser.mjs <지갑당 USDC> [최초 지급 횟수]');
const connection = new Connection('https://api.devnet.solana.com','finalized');
if (await connection.getGenesisHash() !== 'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG')
  throw Error('Solana devnet이 필요합니다.');
const mint = new PublicKey(JSON.parse(readFileSync('docs/devnet-session.json','utf8')).mint);
const authority = key('deployer');
const info = await getMint(connection,mint);
if (!info.mintAuthority?.equals(authority.publicKey) || info.decimals !== 6)
  throw Error('이 시험 mint의 발행 지갑이 필요합니다.');
const { config, vault } = grantAccounts(mint,authority.publicKey);
const [program, old] = await connection.getMultipleAccountsInfo([dispenserId,config]);
if (!program?.executable || (old && !old.owner.equals(dispenserId))) throw Error('지급 프로그램을 확인하세요.');
if (Boolean(countText) === Boolean(old)) throw Error(old ? '최초 충전은 이미 끝났습니다.' : '최초 지급 횟수가 필요합니다.');
const amount = BigInt(amountText)*1_000_000n;
const tx = new Transaction().add(configureGrant(mint,authority.publicKey,amount,Boolean(old)));
if (countText) tx.add(createAssociatedTokenAccountIdempotentInstruction(authority.publicKey,vault,config,mint),
  createMintToCheckedInstruction(mint,vault,authority.publicKey,amount*BigInt(countText),info.decimals));
const sig = await sendAndConfirmTransaction(connection,tx,[authority],{commitment:'finalized'});
console.log('https://explorer.solana.com/tx/'+sig+'?cluster=devnet');
