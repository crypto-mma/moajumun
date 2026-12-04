import { useCallback, useEffect, useState } from 'react';
import { Connection, PublicKey, SYSVAR_CLOCK_PUBKEY, Transaction } from '@solana/web3.js';
import { Program } from '@coral-xyz/anchor';
import { createAssociatedTokenAccountIdempotentInstruction, getAssociatedTokenAddressSync, getMint } from '@solana/spl-token';
import { buyerInstructions } from '../lib/buyer-instructions.mjs';
import { roundAccounts } from '../lib/round-addresses.mjs';
import { formatAmount, orderStatus } from '../lib/order-status.mjs';
import idl from './group_order.json';

const GENESIS = 'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG';
export const short = a => a.slice(0,4) + '…' + a.slice(-4);
export const explorer = (kind,key) => 'https://explorer.solana.com/'+kind+'/'+key+'?cluster=devnet';
const big = v => BigInt(v.toString());

export function connect() {
  const connection = new Connection(DEVNET_RPC,'confirmed');
  return { connection, program: new Program(idl,{connection}) };
}
async function chainTime(connection) {
  const clock = await connection.getAccountInfo(SYSVAR_CLOCK_PUBKEY);
  return clock.data.readBigInt64LE(32);
}
function roundTerms(data) {
  return { total: big(data.total), cap: big(data.cap), deadline: big(data.deadline), minimum: big(data.tiers[0].minimum),
    initialPrice: big(data.tiers[0].price), finalPrice: big(data.finalPrice), settled: 'settled' in data.state };
}
export function reason(e) {
  if (e?.code === 4001 || /reject|cancel/i.test(e?.message ?? '')) return '지갑에서 서명을 취소했습니다.';
  return e?.message || '거래를 보내지 못했습니다.';
}
// Read at call time: a wallet extension may inject itself after the first render.
export const phantom = () => window.phantom?.solana;

// The connected Phantom wallet, shared by the order button and the order list.
export function useWallet() {
  const [buyer,setBuyer] = useState(null), [busy,setBusy] = useState(false), [note,setNote] = useState(null);
  useEffect(() => {
    const wallet = phantom();
    if (!wallet?.on) return;
    const changed = key => { setBuyer(key ? new PublicKey(key.toString()) : null); setNote(null); };
    const disconnected = () => changed(null);
    wallet.on('accountChanged', changed);
    wallet.on('disconnect', disconnected);
    return () => { wallet.removeListener?.('accountChanged', changed); wallet.removeListener?.('disconnect', disconnected); };
  },[]);
  const open = useCallback(async () => {
    setNote(null);
    const wallet = phantom();
    if (!wallet?.isPhantom) { setNote(<>Phantom 지갑이 없으면 <a className="inline" href="https://phantom.com/" target="_blank" rel="noreferrer">phantom.com</a>에서 설치하세요. 지갑 없이도 위 결과는 모두 볼 수 있습니다.</>); return null; }
    setBusy(true);
    try { const { publicKey } = await wallet.connect(); const key = new PublicKey(publicKey.toString()); setBuyer(key); return key; }
    catch (e) { setNote(e?.code === 4001 ? '지갑 연결을 취소했습니다.' : reason(e)); return null; }
    finally { setBusy(false); }
  },[]);
  const close = useCallback(async () => { try { await phantom()?.disconnect?.(); } catch {} setBuyer(null); setNote(null); },[]);
  return { buyer, busy, note, open, close };
}

// Every order this wallet holds in the program, the round on sale first, then newest deadline.
async function readOrders(buyer, featured) {
  const { connection, program } = connect();
  if (await connection.getGenesisHash() !== GENESIS) throw new Error('devnet에 연결할 수 없습니다.');
  const orders = await program.account.order.all([{ memcmp: { offset: 40, bytes: buyer.toBase58() } }]);
  const [rounds, now] = await Promise.all([
    program.account.round.fetchMultiple(orders.map(o => o.account.round)), chainTime(connection)]);
  const mints = new Map();
  for (const r of rounds) if (r && !mints.has(r.mint.toBase58())) mints.set(r.mint.toBase58(), (await getMint(connection,r.mint)).decimals);
  return orders.map((o,i) => {
    const data = rounds[i];
    if (!data) return null;
    const address = o.account.round.toBase58();
    const top = data.tiers.at(-1), status = orderStatus(roundTerms(data), o.account, now);
    // Before the deadline: what this order gets back if the round reaches its lowest price.
    const reach = { minimum: top.minimum.toString(), back: status.quantity * (big(data.tiers[0].price) - big(top.price)) };
    return { address, id: data.id.toString(), seller: data.seller, mint: data.mint, decimals: mints.get(data.mint.toBase58()),
      total: data.total.toNumber(), deadline: data.deadline.toNumber(), reach, status };
  }).filter(Boolean).sort((a,b) => (b.address===featured) - (a.address===featured) || b.deadline - a.deadline);
}

export async function send(wallet, buyer, build) {
  const { connection, program } = connect();
  if (await connection.getGenesisHash() !== GENESIS) throw new Error('devnet에 연결할 수 없습니다.');
  const tx = new Transaction();
  await build(tx, connection, buyerInstructions(program), program);
  const latest = await connection.getLatestBlockhash();
  tx.feePayer = buyer; tx.recentBlockhash = latest.blockhash;
  if (!wallet?.publicKey || wallet.publicKey.toString() !== buyer.toBase58()) throw new Error('연결된 지갑을 다시 확인해 주세요.');
  const signed = await wallet.signTransaction(tx);
  const signature = await connection.sendRawTransaction(signed.serialize());
  const result = await connection.confirmTransaction({ ...latest, signature }, 'confirmed');
  if (result.value.err) throw new Error('거래가 실패했습니다: ' + JSON.stringify(result.value.err));
  return signature;
}

// A payout to the buyer: create their token account first if it is missing.
async function payout(wallet, buyer, order) {
  return send(wallet, buyer, async (tx, connection, builder, program) => {
    const refs = roundAccounts(program.programId, order.seller, order.mint, order.id);
    if (refs.round.toBase58() !== order.address) throw new Error('회차 주소가 일치하지 않습니다.');
    const dest = getAssociatedTokenAddressSync(order.mint, buyer);
    if (!await connection.getAccountInfo(dest)) tx.add(createAssociatedTokenAccountIdempotentInstruction(buyer, dest, buyer, order.mint));
    tx.add(await builder.payout(order.status.action, refs, buyer));
  });
}

const third = {
  claim: ['돌려받을 금액', true], claimed: ['돌려받음', true], refund: ['돌려받을 금액', true], refunded: ['돌려받음', true],
  open: ['결과', false], settling: ['결과', false]
};
const after = { open: '마감 뒤', settling: '정산 대기' };

function OrderRow({ order, label, busy, onAction }) {
  const n = v => formatAmount(v, order.decimals);
  const open = order.status.phase === 'open' && order.reach.back > 0n;
  const [what, amount] = open ? [`${order.reach.minimum}대면 돌려받음`, false] : third[order.status.phase];
  const verb = `${n(order.status.back)} USDC 돌려받기`;
  return <li className="mine">
    <a className="mineRound" href={explorer('address',order.address)} target="_blank" rel="noreferrer">{label}</a>
    <dl>
      <div><dt>수량</dt><dd>{order.status.quantity.toString()}대</dd></div>
      <div><dt>맡긴 금액</dt><dd>{n(order.status.escrow)}<small> USDC</small></dd></div>
      <div><dt>{what}</dt><dd className={order.status.action ? 'due' : ''}>{open ? <>{n(order.reach.back)}<small> USDC</small></> : amount ? <>{n(order.status.back)}<small> USDC</small></> : after[order.status.phase]}</dd></div>
    </dl>
    {order.status.action && <button className="btn small" disabled={!!busy} onClick={() => onAction(order)}>
      {busy === order.address ? '지갑에서 확인 중…' : verb}</button>}
  </li>;
}

// The connected wallet's orders: quantity, escrow, what comes back and the button to take it.
export default function MyOrders({ wallet, featured, labels, version, onChange }) {
  const { buyer } = wallet;
  const [orders,setOrders] = useState(null), [busy,setBusy] = useState(''), [note,setNote] = useState(null);
  const reload = useCallback(async () => {
    if (!buyer) return;
    try { setOrders(await readOrders(buyer, featured)); }
    catch (e) { setNote({ text: reason(e) }); }
  },[buyer, featured]);
  useEffect(() => { setOrders(null); reload(); },[reload, version]);
  async function act(order) {
    setBusy(order.address); setNote(null);
    try { const signature = await payout(phantom(), buyer, order); setNote({ text: '돌려받았습니다.', signature }); await reload(); onChange?.(); }
    catch (e) { setNote({ text: reason(e) }); }
    finally { setBusy(''); }
  }
  if (!buyer) return null;
  return <section className="orders" id="mine" aria-labelledby="mine-title">
    <div className="ordersHead"><h2 id="mine-title">내 주문</h2>
      <span><code title={buyer.toBase58()}>{short(buyer.toBase58())}</code><button className="textBtn" onClick={wallet.close}>연결 해제</button></span></div>
    {orders === null ? <p className="muted" role="status">주문을 읽는 중</p>
      : orders.length === 0 ? <p className="muted">아직 주문이 없습니다</p>
      : <ul>{orders.map(o => <OrderRow key={o.address} order={o} label={labels[o.address] ?? '다른 회차'} busy={busy} onAction={act}/>)}</ul>}
    {note && <p className="note" role="status">{note.text}{note.signature &&
      <> <a href={explorer('tx',note.signature)} target="_blank" rel="noreferrer">거래 보기</a></>}</p>}
  </section>;
}
