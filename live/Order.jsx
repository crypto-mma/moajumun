import { useState } from 'react';
import { PublicKey } from '@solana/web3.js';
import { BN } from '@coral-xyz/anchor';
import { AccountLayout, getAssociatedTokenAddressSync } from '@solana/spl-token';
import { buyerOrder, roundAccounts } from '../lib/round-addresses.mjs';
import { claimGrant, dispenserId, orderBytes, quoteGrant, showSol } from '../lib/dispenser.mjs';
import { canDeposit, formatAmount } from '../lib/order-status.mjs';
import { connect, explorer, phantom, reason, send } from './MyOrders.jsx';

function offer(quote) {
  if (quote.received) return { text: '이 지갑은 이미 시험용 USDC를 받았습니다.', solLink: quote.sol === 0 };
  if (quote.empty) return { text: '지급 금고에 남은 시험용 USDC가 부족합니다.', solLink: quote.sol === 0 };
  const budget = `수령과 1대 주문에 약 ${showSol(quote.required)} devnet SOL`;
  if (quote.sol < quote.required) return { text: budget + '이 필요합니다.', solLink: true };
  return { text: `시험용 USDC 부족 · 지갑당 ${formatAmount(quote.amount)} USDC 1회 · ${budget}`, grant: true };
}

// Quantity, one order button, and one line of state. The deposit goes to the round's vault on devnet.
export default function Order({ round, mint, wallet, onOrdered }) {
  const [quantity,setQuantity] = useState(1), [busy,setBusy] = useState(false), [note,setNote] = useState(null);
  const max = Math.max(1, round.left);
  const unit = BigInt(round.depositUnits);
  const total = formatAmount(unit * BigInt(quantity));
  const step = d => { setNote(null); setQuantity(q => Math.min(max, Math.max(1, q + d))); };
  async function order(receive = false) {
    setNote(null);
    const buyer = wallet.buyer ?? await wallet.open();
    if (!buyer) return;
    setBusy(receive ? 'grant' : 'order');
    try {
      const { connection, program } = connect();
      const key = new PublicKey(round.address);
      const data = await program.account.round.fetch(key);
      const refs = roundAccounts(program.programId, data.seller, data.mint, data.id.toString());
      if (!refs.round.equals(key) || !data.mint.equals(new PublicKey(mint))) throw new Error('회차 주소가 일치하지 않습니다.');
      const [now, left] = [BigInt(Math.floor(Date.now() / 1000)), BigInt(data.cap.sub(data.total).toString())];
      if (!canDeposit({ deadline: BigInt(data.deadline.toString()), total: BigInt(data.total.toString()), cap: BigInt(data.cap.toString()) }, now)
        || !('open' in data.state)) { setNote({ text: '이 회차는 주문을 받지 않습니다.' }); return; }
      if (BigInt(quantity) > left) { setNote({ text: `지금 주문할 수 있는 수량은 ${left}대입니다.` }); return; }
      const need = BigInt(data.tiers[0].price.toString()) * BigInt(quantity);
      const orderAccount = buyerOrder(program.programId, key, buyer);
      const tokenAccount = await connection.getAccountInfo(getAssociatedTokenAddressSync(data.mint, buyer));
      const have = tokenAccount ? AccountLayout.decode(tokenAccount.data).amount : 0n;
      if (have < need || receive) {
        const quote = await quoteGrant(connection, data.mint, buyer, orderAccount);
        const next = offer(quote);
        if (!receive || !next.grant) { setNote({ ...next, owner: buyer.toBase58() }); return; }
        const signature = await send(phantom(), buyer, async tx => tx.add(...claimGrant(data.mint, buyer, quote.amount)));
        setQuantity(1);
        setNote({ text: `${formatAmount(quote.amount)} 시험용 USDC를 받았습니다.`, signature, owner: buyer.toBase58() });
        return;
      }
      const [exists, rent, reserve, balance] = await Promise.all([
        connection.getAccountInfo(orderAccount), connection.getMinimumBalanceForRentExemption(orderBytes),
        connection.getMinimumBalanceForRentExemption(0), connection.getBalance(buyer)
      ]);
      const fees = (exists?.owner.equals(program.programId) ? 0 : Math.max(0, rent - (exists?.lamports ?? 0))) + 5_000 + reserve;
      if (balance < fees) { setNote({ text: `주문에 약 ${showSol(fees)} devnet SOL이 필요합니다.`, solLink: true }); return; }
      const signature = await send(phantom(), buyer, async (tx, c, builder) => tx.add(await builder.deposit(refs, buyer, new BN(quantity))));
      setNote({ text: `${quantity}대 주문했습니다.`, signature }); onOrdered?.();
    } catch (e) {
      const failure = receive ? e.logs?.find(line => line.startsWith('Program '+dispenserId+' failed: custom program error:')) : undefined;
      if (failure?.endsWith(' 0x1')) setNote({ text: '이 지갑은 이미 시험용 USDC를 받았습니다.' });
      else if (failure?.endsWith(' 0x2')) setNote({ text: '지급 금고에 남은 시험용 USDC가 부족합니다.' });
      else setNote({ text: reason(e) });
    }
    finally { setBusy(false); }
  }
  const working = busy || wallet.busy;
  const visible = !note?.owner || note.owner === wallet.buyer?.toBase58() ? note : null;
  const line = busy === 'grant' ? '시험용 USDC를 받는 중입니다…' : visible?.text ?? wallet.note;
  return <div className="order">
    <div className="orderRow">
      <div className="qty" role="group" aria-label="수량">
        <button type="button" aria-label="1대 줄이기" disabled={quantity <= 1 || working} onClick={() => step(-1)}>−</button>
        <output aria-live="polite">{quantity}</output>
        <button type="button" aria-label="1대 늘리기" disabled={quantity >= max || working} onClick={() => step(1)}>+</button>
      </div>
      <button className="btn" disabled={working} onClick={() => order()}>
        {wallet.busy ? '지갑 연결 중…' : busy === 'order' ? '지갑에서 확인 중…' : `${total} USDC 주문하기`}</button>
    </div>
    {line && <p className="note" role="status">{line}{visible?.signature &&
      <> <a href={explorer('tx',visible.signature)} target="_blank" rel="noreferrer">거래 보기</a></>}
      {visible?.solLink && <a href="https://faucet.solana.com/" target="_blank" rel="noreferrer">devnet SOL 받기</a>}</p>}
    {visible?.grant && !working && <button className="textBtn" onClick={() => order(true)}>시험용 USDC 받기</button>}
  </div>;
}
