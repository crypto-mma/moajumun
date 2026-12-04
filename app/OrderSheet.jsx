'use client';
import { useEffect, useRef, useState } from 'react';
export const short = address => address.slice(0,5) + '…' + address.slice(-5);
const fmtTime = n => new Date(n*1000).toLocaleString('ko-KR',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false,timeZone:'Asia/Seoul'});
export const network = c => c === 'devnet' ? 'Solana Devnet' : '로컬 validator';
const amount = s => Number(String(s).replace(/,/g,''));
const usdc = n => n.toLocaleString('en-US');

// The tier the chain is pricing at now, and the one just below it.
function tierStep(r) {
  const index = r.tiers.findLastIndex(t => t.minimum <= r.total);
  const previous = index >= 1 ? r.tiers[index-1] : null;
  const initial = amount(r.tiers[0].price);
  return {
    reached: index >= 0,
    previousPrice: previous?.price ?? null,
    // What the buyer would have got back at the previous price: quantity × (first price − previous price).
    previousBack: previous ? usdc(r.quantity * (initial - amount(previous.price))) : null
  };
}

// Plays a change once when a value moves while the page is open; never on first paint.
function useChanged(value) {
  const seen = useRef(value), [count,setCount] = useState(0);
  useEffect(() => {
    if (seen.current !== value) { seen.current = value; setCount(c => c+1); }
  },[value]);
  return count;
}

function Cells({ r, success }) {
  const fillFrom = useRef(r.total), [fresh,setFresh] = useState(null);
  useEffect(() => {
    if (r.total > fillFrom.current) setFresh([fillFrom.current, r.total]);
    fillFrom.current = r.total;
  },[r.total]);
  const reached = r.total >= r.tiers[0].minimum;
  return <div className={'strip' + (reached ? ' reached' : r.closed ? ' short' : '')} style={{'--n':r.cap}} role="meter" aria-label="모인 수량" aria-valuemin={0} aria-valuemax={r.cap} aria-valuenow={r.total}>
    <div className="marks" aria-hidden="true">{r.tiers.map((t,i) => {
      const hit = r.total >= t.minimum, missed = !hit && r.closed;
      return <span key={t.minimum} className={'mark' + (hit ? ' hit' : '') + (missed ? ' missed' : '')} style={{'--k':t.minimum}}>
        <b>{t.minimum}대{i===0 ? ' 성사' : ''}</b> {t.price} USDC{hit ? ' · 닿음' : missed ? ' · 못 닿음' : ''}</span>;
    })}</div>
    <ol className="cells" aria-hidden="true">{Array.from({length:r.cap},(_,i) =>
      <li key={i} className={(i < r.total ? 'on' : '') + (fresh && i >= fresh[0] && i < fresh[1] ? ' fresh' : '')}/>)}</ol>
    <div className="scale" aria-hidden="true"><span>1대</span><span>{r.cap}대</span></div>
  </div>;
}

function Price({ r, step }) {
  const changed = useChanged(r.price);
  return <span className={'price' + (step.reached ? ' reached' : '') + (changed ? ' changed' : '')} key={changed}>
    {step.previousPrice && <s className="was">{step.previousPrice}</s>}
    <strong className="now">{r.price}</strong> USDC</span>;
}

function Statement({ r, success, step, refundTx }) {
  const qty = <><strong>{r.total}</strong>대</>;
  if (!success && r.closed && !r.funded) {
    return <p className="statement">{qty}에서 마감. {r.paid
      ? <>미달 구매자가 맡긴 <strong>{r.escrow}</strong> USDC를 판매사 없이 돌려받았습니다.{refundTx && <> <a className="txLink" href={refundTx.href} target="_blank" rel="noreferrer">반환 거래 보기</a></>}</>
      : <>최소 {r.tiers[0].minimum}대에 못 닿아 맡긴 <strong>{r.escrow}</strong> USDC를 판매사 없이 전액 찾을 수 있습니다.</>}</p>;
  }
  return <p className="statement">{qty}{r.closed ? '에서 마감' : ' 모임'}<i className="sep"/>{r.settled || r.closed ? '최종 단가' : '지금 단가'} <Price r={r} step={step}/></p>;
}

function BuyerRow({ r, success, step }) {
  const label = r.paid ? (success ? '받은 차액' : '돌려받은 금액') : !r.closed ? '지금 마감되면 돌려받을 금액' : (success ? '청구할 차액' : '반환 받을 금액');
  const changed = useChanged(r.back);
  const showPrevious = success && step.previousBack !== null && !r.closed;
  return <table className="buyer">
    <thead><tr><th>{success ? '첫 구매자' : '미달 구매자'}</th><th>내 수량 (대)</th><th>맡긴 금액 (USDC)</th>
      <th>{label} (USDC){!r.closed && <span className="hint"> 예상</span>}</th></tr></thead>
    <tbody><tr><th><code title={r.buyer}>{short(r.buyer)}</code></th><td>{r.quantity}</td><td>{r.escrow}</td>
      <td className="back"><span className={changed ? 'flash' : ''} key={changed} data-testid={success ? 'first-return' : 'refund-return'}>
        {showPrevious && <><s className="was">{step.previousBack}</s><span className="arrow" aria-label="에서">→</span></>}
        <strong>{r.back}</strong></span></td></tr></tbody>
  </table>;
}

export function Round({ r, success, transactions }) {
  const step = tierStep(r);
  const seconds = Math.max(0,r.deadline-r.now);
  const status = r.settled ? '정산 완료' : r.closed ? (r.funded ? '마감 · 정산 대기' : r.paid ? '반환 완료' : '마감 · 반환 가능') : seconds+'초 남음';
  const refundTx = [...transactions].reverse().find(t => t.label.includes('미달') && t.label.includes('반환'));
  return <section className={'round ' + (success ? 'success' : 'failure')} aria-labelledby={success ? 'r1' : 'r2'}>
    <header className="roundHead"><h2 id={success ? 'r1' : 'r2'}>{success ? '성사 회차' : '미달 회차'}</h2>
      <p className="roundMeta">마감 {fmtTime(r.deadline)} KST<i className="sep"/><b>{status}</b></p></header>
    <Cells r={r} success={success}/>
    <Statement r={r} success={success} step={step} refundTx={refundTx}/>
    <BuyerRow r={r} success={success} step={step}/>
  </section>;
}

const ledgerRows = [['예치 합계','deposited'],['판매사 몫','seller'],['수수료','fee'],
  ['구매자 차액 합계','difference'],['차액 청구 완료','claimed'],['차액 미청구','pending'],
  ['미달 반환 완료','refunds'],['현재 금고 잔액','vaultBalance']];
const RECENT = 8;

function TxRow({ t }) {
  return <li><a href={t.href} target="_blank" rel="noreferrer"><span>{t.label}</span><code>{short(t.signature)}</code></a></li>;
}

export function Ledger({ rounds, transactions, evidence = false, note = null }) {
  const list = [...transactions].reverse();
  const recent = list.slice(0,RECENT), older = list.slice(RECENT);
  function cell(which, field) {
    const r = rounds[which];
    if (!evidence) return r[field];
    const addr = field === 'vaultBalance' ? r.vault : r.address;
    const deposit = which === 'failure' ? ['미달 9대 예치'] : ['20번째 예치','추가 18대 예치','첫 구매자 1대 예치'];
    const payout = which === 'failure' ? ['미달 전액 반환',...deposit]
      : ['추가 구매자 차액 청구','첫 구매자 차액 청구','성사 회차 정산',...deposit];
    const amounts = ['seller','fee','difference','refunds'];
    let sources = payout;
    if (field === 'deposited') sources = deposit;
    else if (which === 'success' && amounts.includes(field)) sources = ['성사 회차 정산',...deposit];
    const tx = sources.map(label => transactions.find(t => t.label === label)).find(Boolean);
    return <a href={tx?.href ?? 'https://explorer.solana.com/address/'+addr+'?cluster=devnet'}
      target="_blank" rel="noreferrer" title={tx?.label ?? 'devnet 계정 확인'}>{r[field]}</a>;
  }
  return <section className="ledger" id="ledger" aria-labelledby="ledger-title">
    <header><h2 id="ledger-title">판매사 장부</h2>{note}
      {(!rounds.success.closed || !rounds.failure.closed) && <p className="ledgerNote">마감 전 판매사 몫과 수수료는 지금 수량으로 계산한 예상액입니다.</p>}</header>
    <div className="ledgerGrid">
      <table className="book"><thead><tr><th>항목</th><th>성사 회차 (USDC)</th><th>미달 회차 (USDC)</th></tr></thead>
        <tbody>{ledgerRows.map(([name,k]) => <tr key={k} className={'row-' + k}><th>{name}</th><td>{cell('success',k)}</td><td>{cell('failure',k)}</td></tr>)}</tbody></table>
      <div className="history"><div className="historyHead"><h3>거래 기록</h3><span>{list.length}건 · 최근 순</span></div>
        <ul>{recent.map(t => <TxRow key={t.signature} t={t}/>)}</ul>
        {older.length > 0 && <details><summary>이전 거래 {older.length}건 보기</summary>
          <ul>{older.map(t => <TxRow key={t.signature} t={t}/>)}</ul></details>}</div>
    </div>
  </section>;
}

export const introduction = '최소 수량이 모여야 만드는 물건의 선주문을 USDC로 모으고, 미달 환불과 단가 차액을 구매자가 직접 찾는 공동주문 도구';
export function Header({data}) {
  return <>
    <header className="top"><div className="topInner">
      <a className="brand" href="#rounds">모아주문</a><span className="unit">첫 사례 · 솔라나 기기</span>
      <nav aria-label="화면 안 이동"><a href="#rounds">회차</a><a href="#ledger">장부</a><span className="net">{data ? network(data.cluster) : '연결 중'}</span></nav>
    </div></header>
    <div className="intro"><h1>최소 수량이 모여야 만드는 물건의 공동주문</h1><p>{introduction}</p></div>
  </>;
}
