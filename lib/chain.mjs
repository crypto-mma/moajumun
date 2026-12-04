import { readSession, formatUnits } from './read-session.mjs';
export { formatUnits };
import { existsSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { resolve } from 'node:path';
import { Connection, PublicKey, SystemProgram, Transaction, sendAndConfirmTransaction, SYSVAR_CLOCK_PUBKEY } from '@solana/web3.js';
import { TOKEN_PROGRAM_ID, MINT_SIZE, AccountLayout, createInitializeMint2Instruction, createMintToInstruction, createAssociatedTokenAccountIdempotentInstruction } from '@solana/spl-token';
import { addresses, ata, idl, instructions, programId, TREASURY, UNIT } from './program.mjs';
import { localRpc } from './local-rpc.mjs';
import { key, keyDir } from './keys.mjs';

export const cluster = process.env.DEMO_CLUSTER || 'local';
const endpoints = { local: localRpc, devnet: 'https://api.devnet.solana.com' };
if (!Object.hasOwn(endpoints, cluster)) throw new Error('DEMO_CLUSTER=local 또는 devnet만 허용합니다.');
export const rpc = endpoints[cluster];
export const connection = new Connection(rpc, 'confirmed');
const ix = instructions(connection);
const stateFile = resolve(keyDir, 'session-' + cluster + '.json');
const pk = value => new PublicKey(value);
export const explorer = sig => 'https://explorer.solana.com/tx/' + sig + (cluster === 'devnet' ? '?cluster=devnet' : '?cluster=custom&customUrl=' + encodeURIComponent(rpc));
export function manifest() { return existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, 'utf8')) : null; }
export function displaySession() {
  const active = manifest();
  if (active || cluster !== 'devnet') return active;
  const published = resolve('docs/devnet-session.json');
  return existsSync(published) ? JSON.parse(readFileSync(published, 'utf8')) : null;
}
function save(s) {
  const temp = stateFile + '.tmp';
  writeFileSync(temp, JSON.stringify(s, null, 2), { mode: 0o600 });
  renameSync(temp, stateFile);
  writeFileSync(resolve(keyDir, `session-${cluster}-${s.tag}.json`), JSON.stringify(s, null, 2), { mode: 0o600 });
}
function refs(s) {
  const mint = pk(s.mint), seller = pk(s.people.seller);
  return { success: addresses(seller,mint,s.ids.success), failure: addresses(seller,mint,s.ids.failure) };
}
const human = { seller: '판매사', fee: '수수료', first: '첫 구매자', bulk: '추가 구매자', refund: '미달 구매자' };
function tokenBalance(info) { return info ? AccountLayout.decode(info.data).amount : 0n; }
async function balances(s) {
  const rounds = refs(s);
  const entries = [...Object.entries(s.people).map(([k,v]) => [human[k], ata(pk(v),pk(s.mint))]),
    ['성사 금고', rounds.success.vault], ['미달 금고', rounds.failure.vault]];
  const accounts = await connection.getMultipleAccountsInfo(entries.map(e=>e[1]));
  return Object.fromEntries(entries.map(([label],i) => [label, accounts[i] ? formatUnits(tokenBalance(accounts[i])) : '—']));
}
export async function chainTime() {
  const info = await connection.getAccountInfo(SYSVAR_CLOCK_PUBKEY);
  return Number(info.data.readBigInt64LE(32));
}
async function record(s, label, payer, builders, extra = []) {
  const tx = new Transaction().add(...await Promise.all(builders));
  const signature = await sendAndConfirmTransaction(connection, tx, [payer, ...extra], { commitment: 'confirmed' });
  return receipt(s,label,signature,payer.publicKey);
}
async function receipt(s,label,signature,payer) {
  const row = { label, signature, payer: payer.toBase58(), balances: await balances(s) };
  s.transactions.push(row);
  save(s);
  console.log(label + ' ' + signature);
  return row;
}
const wallet = (s, role) => key('demo-' + s.tag + '-' + role);

async function walletBudgets(payer, seller) {
  const space = name => {
    const bytes = Number(idl.constants?.find(c => c.name === name)?.value);
    if (!Number.isSafeInteger(bytes) || bytes <= 0) throw new Error('계정 크기 정보를 갱신하려면 anchor build를 실행하세요.');
    return bytes;
  };
  const [roundRent, vaultRent, orderRent, walletRent, { blockhash }] = await Promise.all([
    ...[space('ROUND_SPACE'), AccountLayout.span, space('ORDER_SPACE'), 0].map(
      bytes => connection.getMinimumBalanceForRentExemption(bytes)
    ),
    connection.getLatestBlockhash()
  ]);
  const message = new Transaction({ feePayer: payer, recentBlockhash: blockhash })
    .add(SystemProgram.transfer({ fromPubkey: payer, toPubkey: seller, lamports: 1 }))
    .compileMessage();
  const { value: fee } = await connection.getFeeForMessage(message);
  if (fee === null) throw new Error('시연 거래의 서명 수수료를 조회할 수 없습니다.');
  // Each signer keeps the rent-exempt minimum and one spare transaction fee.
  const reserve = walletRent + fee;
  return {
    seller: 2 * (roundRent + vaultRent) + fee + reserve,
    first: orderRent + 2 * fee + reserve,
    bulk: orderRent + 4 * fee + reserve,
    refund: orderRent + 2 * fee + reserve
  };
}

export async function prepare(seconds = 70) {
  const tag = randomBytes(5).toString('hex');
  const roles = ['seller','fee','first','bulk','refund'];
  const s = { tag, cluster, rpc, programId: programId.toBase58(), people: {}, ids: { success: '1', failure: '2' }, transactions: [] };
  const payer = key('deployer'), mintKey = wallet(s, 'mint'), mint = mintKey.publicKey;
  const program = await connection.getAccountInfo(programId);
  if (!program?.executable) throw new Error('프로그램을 먼저 배포하거나 로컬 validator를 시작하세요.');
  // New rounds can only pay the program's fixed treasury.
  for (const role of roles) s.people[role] = (role === 'fee' ? TREASURY : wallet(s,role).publicKey).toBase58();
  const budgets = await walletBudgets(payer.publicKey, pk(s.people.seller));
  s.mint = mint.toBase58();
  const r = refs(s);
  s.rounds = { success: r.success.round.toBase58(), failure: r.failure.round.toBase58() };
  await record(s, '시험용 USDC 발행 계정 생성', payer, [
    SystemProgram.createAccount({ fromPubkey: payer.publicKey, newAccountPubkey: mint, space: MINT_SIZE,
      lamports: await connection.getMinimumBalanceForRentExemption(MINT_SIZE), programId: TOKEN_PROGRAM_ID }),
    createInitializeMint2Instruction(mint, 6, payer.publicKey, null)
  ], [mintKey]);
  for (const role of roles) {
    const owner = pk(s.people[role]), account = ata(owner,mint);
    const ixs = [createAssociatedTokenAccountIdempotentInstruction(payer.publicKey, account, owner, mint)];
    if (role !== 'fee') ixs.push(SystemProgram.transfer({ fromPubkey: payer.publicKey, toPubkey: owner, lamports: budgets[role] }));
    const units = { first: 100n, bulk: 1900n, refund: 900n }[role];
    if (units) ixs.push(createMintToInstruction(mint, account, payer.publicKey, units*UNIT));
    await record(s, human[role] + ' 계정 준비', payer, ixs);
  }
  const seller = wallet(s,'seller'), feeOwner = pk(s.people.fee);
  const now = await chainTime();
  s.deadline = now + seconds;
  await record(s, '두 회차 개설', seller, [
    ix.open(r.success,seller.publicKey,feeOwner,1,s.deadline,undefined,20),
    ix.open(r.failure,seller.publicKey,feeOwner,2,s.deadline,undefined,20)
  ]);
  for (const [which,role,n,label] of [['success','first',1,'첫 구매자 1대 예치'],['success','bulk',18,'추가 18대 예치'],['failure','refund',9,'미달 9대 예치']]) {
    const buyer = wallet(s,role);
    await record(s,label,buyer,[ix.deposit(r[which],buyer.publicKey,n)]);
  }
  return s;
}
export async function act(s, action) {
  const r = refs(s);
  const role = { deposit: 'bulk', settle: 'bulk', claim: 'first', claimBulk: 'bulk', refund: 'refund' }[action];
  if (!role) throw new Error('지원하지 않는 작업');
  const signer = wallet(s,role), buyer = signer.publicKey;
  const actions = {
    deposit: ['20번째 예치', () => ix.deposit(r.success,buyer,1)],
    settle: ['성사 회차 정산', () => ix.settle(r.success,pk(s.people.seller),pk(s.people.fee))],
    claim: ['첫 구매자 차액 청구', () => ix.payout('claimDifference',r.success,buyer)],
    claimBulk: ['추가 구매자 차액 청구', () => ix.payout('claimDifference',r.success,buyer)],
    refund: ['미달 전액 반환', () => ix.payout('refund',r.failure,buyer)]
  };
  const [label,build] = actions[action];
  return record(s,label,signer,[build()]);
}

// The connected test wallet signs in the browser. Only broadcast the quoted instruction.
export async function browserPurchase(s, {action, address, operation, bytes}) {
  const role = ['first','bulk','refund'].find(k=>s.people[k]===address);
  const buyer = pk(address), r = refs(s);
  let instruction, label;
  if (role==='bulk' && operation==='deposit') {
    instruction = await ix.deposit(r.success,buyer,1); label = '지갑 1대 예치';
  } else if (role==='refund' && operation==='refund') {
    instruction = await ix.payout('refund',r.failure,buyer); label = '지갑 미달 반환';
  } else if ((role==='first'||role==='bulk') && operation==='claim') {
    instruction = await ix.payout('claimDifference',r.success,buyer); label = '지갑 차액 청구';
  } else throw new Error('시험용 구매자와 작업이 일치하지 않습니다.');
  const draft = blockhash => new Transaction({ feePayer:buyer, recentBlockhash:blockhash }).add(instruction);
  if (action==='walletDraft') {
    const {blockhash} = await connection.getLatestBlockhash();
    return { bytes:[...draft(blockhash).serialize({requireAllSignatures:false})] };
  }
  if (!Array.isArray(bytes) || bytes.length>1232) throw new Error('잘못된 거래 크기');
  const signed = Transaction.from(Buffer.from(bytes));
  if (!draft(signed.recentBlockhash).serializeMessage().equals(signed.serializeMessage()) || !signed.verifySignatures())
    throw new Error('서명한 거래가 주문 내용과 다릅니다.');
  const signature = await connection.sendRawTransaction(signed.serialize());
  const result = await connection.confirmTransaction(signature,'confirmed');
  if (result.value.err) throw new Error(JSON.stringify(result.value.err));
  if (!s.transactions.some(t=>t.signature===signature)) await receipt(s,label,signature,buyer);
  return { signature };
}

export function snapshot(s) {
  return readSession(connection, ix.program, s, cluster);
}
