import { readFileSync } from 'node:fs';
import { Connection, Keypair, PublicKey, Transaction, sendAndConfirmTransaction } from '@solana/web3.js';
import { createAssociatedTokenAccountIdempotentInstruction } from '@solana/spl-token';
import { addresses, ata, instructions, programId } from '../lib/program.mjs';

const [action, roundAddress, keyPath, ...extra] = process.argv.slice(2);
if (!['claim','refund'].includes(action) || !roundAddress || !keyPath || extra.length) {
  throw new Error('사용법: node scripts/buyer-payout.mjs claim|refund <회차 주소> <구매자 키 파일>');
}
const connection = new Connection('https://api.devnet.solana.com','confirmed');
if (await connection.getGenesisHash() !== 'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG') throw new Error('devnet을 확인할 수 없습니다.');
const buyer = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(keyPath,'utf8'))));
const published = JSON.parse(readFileSync(new URL('../live/group_order.json',import.meta.url),'utf8'));
if (programId.toBase58() !== published.address) throw new Error('빌드 IDL이 배포된 devnet 프로그램과 일치하지 않습니다.');
const ix = instructions(connection);
const round = new PublicKey(roundAddress);
const data = await ix.program.account.round.fetch(round);
const accounts = addresses(data.seller, data.mint, data.id);
if (!accounts.round.equals(round) || !accounts.vault.equals(data.vault)) throw new Error('프로그램 회차 주소가 일치하지 않습니다.');
const destination = ata(buyer.publicKey, data.mint);
const tx = new Transaction();
if (!(await connection.getAccountInfo(destination))) {
  tx.add(createAssociatedTokenAccountIdempotentInstruction(buyer.publicKey,destination,buyer.publicKey,data.mint));
}
tx.add(await ix.payout(action === 'claim' ? 'claimDifference' : 'refund', accounts,buyer.publicKey));
const signature = await sendAndConfirmTransaction(connection, tx, [buyer], {commitment:'confirmed'});
console.log('https://explorer.solana.com/tx/'+signature+'?cluster=devnet');
