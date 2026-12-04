import { createRoot } from 'react-dom/client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Connection } from '@solana/web3.js';
import { Program } from '@coral-xyz/anchor';
import idl from './group_order.json';
import { readSession } from '../lib/read-session.mjs';
import { readCurrent } from '../lib/current-round.mjs';
import MyOrders, { explorer, short, useWallet } from './MyOrders.jsx';
import Order from './Order.jsx';
import Device, { views } from './Device.jsx';

const genesis = 'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG';
const PRODUCT = '솔라나 기기';
async function load(name) {
  const response = await fetch(new URL('./'+name+'.json',import.meta.url),{cache:'no-store'});
  if (!response.ok) throw new Error('공개 기록을 읽을 수 없습니다.');
  return response.json();
}
const DAYS = ['일','월','화','수','목','금','토'];
function kst(seconds, time = true) {
  const d = new Date((seconds + 9*3600)*1000);
  const hm = String(d.getUTCHours()).padStart(2,'0') + ':' + String(d.getUTCMinutes()).padStart(2,'0');
  return `${d.getUTCMonth()+1}월 ${d.getUTCDate()}일 (${DAYS[d.getUTCDay()]})` + (time ? ' ' + hm : '');
}
function remaining(deadline) {
  const left = deadline - Date.now()/1000;
  if (left >= 86400) return [Math.floor(left/86400), '일'];
  if (left >= 3600) return [Math.floor(left/3600), '시간'];
  return [Math.max(1, Math.ceil(left/60)), '분'];
}

// The two finished rounds from the session record and the round on sale, from the build's
// snapshot first, then from devnet itself when the page opens and every minute after.
function useRounds() {
  const [data,setData] = useState(null), [state,setState] = useState('loading');
  const active = useRef(false), last = useRef(null);
  const refresh = useCallback(async () => {
    if (active.current) return;
    active.current = true; setState('loading');
    try {
      const [session, open] = await Promise.all([load('session'), load('open-round')]);
      if (last.current?.tag !== session.tag) {
        last.current = null; setData(null);
        const saved = await load('snapshot').catch(() => null);
        if (saved?.tag === session.tag && saved.programId === session.programId) { last.current = {...saved, open}; setData(last.current); }
      }
      const connection = new Connection(DEVNET_RPC,{commitment:'finalized',disableRetryOnRateLimit:true,
        fetch:(url,opts)=>fetch(url,{...opts,signal:AbortSignal.timeout(10000)})});
      if (await connection.getGenesisHash() !== genesis) throw new Error('devnet 연결을 확인할 수 없습니다.');
      const program = new Program(idl,{connection});
      const [value, current] = await Promise.all([readSession(connection,program,session,'devnet','finalized'),
        readCurrent(connection,program,session,open.round,'finalized',open.filming)]);
      if (last.current && value.slot < last.current.slot) throw new Error('RPC가 이전 슬롯을 반환했습니다.');
      last.current = { ...value, current, open }; setData(last.current); setState('live');
    } catch { setState('unavailable'); }
    finally { active.current = false; }
  },[]);
  useEffect(() => {
    refresh();
    const timer = setInterval(() => { if (!document.hidden) refresh(); },60000);
    return () => clearInterval(timer);
  },[refresh]);
  return { data, state, refresh };
}
// The snapshot's round stops being on sale once its deadline passes, even before devnet answers.
const onSale = data => { const r = data.current?.round; return r && r.deadline > Date.now()/1000 ? r : null; };

function Gallery() {
  const [view,setView] = useState('front');
  return <div className="gallery">
    <div className="stage"><Device view={view} label={PRODUCT + ' ' + views.find(v => v[0] === view)[1] + ' 그림'}/></div>
    <div className="thumbs" role="group" aria-label="그림 고르기">{views.map(([id,name]) =>
      <button key={id} className={id === view ? 'on' : ''} aria-pressed={id === view} aria-label={name} onClick={() => setView(id)}>
        <Device view={id} label=""/></button>)}</div>
  </div>;
}

// Units ordered against the cap, with the minimum and each price tier marked where it falls.
function Meter({ r }) {
  const at = n => (n / r.cap * 100) + '%';
  const marks = [{ n: r.tiers[0].minimum, text: `최소 ${r.tiers[0].minimum}대` },
    ...r.tiers.slice(1).map(t => ({ n: t.minimum, text: <>{t.minimum}대 {t.price}<span className="long"> USDC</span></> }))];
  return <div className="meter">
    <div className="bar" role="img" aria-label={`${r.cap}대 중 ${r.total}대`}>
      <i style={{width: at(r.total)}}/>{marks.map(m => <b key={m.n} className={r.total >= m.n ? 'hit' : ''} style={{left: at(m.n)}}/>)}
    </div>
    <div className="marks" aria-hidden="true">{marks.map(m =>
      <span key={m.n} className={r.total >= m.n ? 'hit' : ''} style={{left: at(m.n)}}>{m.text}</span>)}
      <span className="end">상한 {r.cap}대</span></div>
  </div>;
}

function Buy({ data, wallet, onOrdered }) {
  const r = onSale(data);
  if (!r) return <div className="buy" id="order">
    <p className="kicker"><span className="chip off">준비 중</span>공동주문</p>
    <h1 id="product-title">{PRODUCT}</h1>
    <p className="empty">다음 회차를 준비하고 있습니다.</p>
    <a className="btn ghost wide" href="#past">지난 회차 보기</a>
    {data.open?.filming && !wallet.buyer && <button className="textBtn mineLink" disabled={wallet.busy} onClick={wallet.open}>내 주문 보기</button>}
  </div>;
  const [n, unit] = remaining(r.deadline), top = r.tiers.at(-1);
  return <div className="buy" id="order">
    <p className="kicker"><span className="chip">진행 중</span>공동주문</p>
    <h1 id="product-title">{PRODUCT}</h1>
    <dl className="stats">
      <div><dt>모인 수량</dt><dd className="hot"><b>{r.total}</b>대</dd></div>
      <div><dt>지금 단가</dt><dd><b>{r.price}</b>USDC</dd></div>
      <div><dt>남은 기간</dt><dd><b>{n}</b>{unit}</dd></div>
    </dl>
    <div className="progress">
      <p className="next">{r.next ? <>{r.next.need}대 더 모이면 <b>{r.next.price} USDC</b></> : r.full ? '수량이 다 찼습니다' : <b>{r.price} USDC 확정 구간</b>}</p>
      <Meter r={r}/>
    </div>
    <dl className="facts">
      <div><dt>마감</dt><dd>{kst(r.deadline)}</dd></div>
      <div><dt>반환</dt><dd>{r.minimum}대 미만이면 전액 · {top.minimum}대부터 대당 {Number(r.deposit) - Number(top.price)} USDC</dd></div>
      <div><dt>배송</dt><dd>판매사 책임 · 프로그램이 보장하지 않음</dd></div>
    </dl>
    {r.full ? <button className="btn wide" disabled>수량이 다 찼습니다</button>
      : <Order key={r.address} round={r} mint={data.mint} wallet={wallet} onOrdered={onOrdered}/>}
    {!wallet.buyer && <button className="textBtn mineLink" disabled={wallet.busy} onClick={wallet.open}>내 주문 보기</button>}
  </div>;
}

function Tabs() {
  const items = [['info','상품 정보'],['past','지난 회차']];
  const [current,setCurrent] = useState('info');
  useEffect(() => {
    const seen = new IntersectionObserver(entries => {
      for (const e of entries) if (e.isIntersecting) setCurrent(e.target.id);
    },{rootMargin:'-45% 0px -50% 0px'});
    for (const [id] of items) { const el = document.getElementById(id); if (el) seen.observe(el); }
    return () => seen.disconnect();
  },[]); // eslint-disable-line react-hooks/exhaustive-deps
  return <nav className="tabs" aria-label="상세 정보"><div className="wrap">{items.map(([id,name]) =>
    <a key={id} href={'#'+id} aria-current={current === id ? 'true' : undefined}>{name}</a>)}</div></nav>;
}

const addr = (kind, key) => <a href={explorer(kind,key)} target="_blank" rel="noreferrer"><code>{short(key)}</code></a>;
function Info({ data }) {
  const r = onSale(data);
  const rows = r ? [['최소 수량',r.minimum+'대'],['단가',r.tiers.map(t => `${t.minimum}대부터 ${t.price} USDC`).join(' · ')],
    ['주문 상한',r.cap+'대'],['수수료',`${r.feeBps/100}% · 판매사 몫에서 뺌`],['결제','USDC · Solana devnet 시험용 토큰'],
    ['회차',addr('address',r.address)],['금고',<>{addr('address',r.vault)}<span className="muted"> · {r.vaultBalance} USDC</span></>],
    ['판매사',addr('address',data.seller)],
    ...(r.address === data.open?.round && data.open.openedBy ? [['개설 거래',addr('tx',data.open.openedBy)]] : [])]
    : [['결제','USDC · Solana devnet 시험용 토큰'],['판매사',addr('address',data.seller)]];
  return <section className="detail" id="info" aria-labelledby="info-title"><div className="wrap">
    <h2 id="info-title">상품 정보</h2>
    <table className="spec"><tbody>{rows.map(([k,v]) => <tr key={k}><th scope="row">{k}</th><td>{v}</td></tr>)}</tbody></table>
  </div></section>;
}

const money = [['맡긴 금액','deposited'],['판매사 몫','seller'],['수수료','fee'],['돌려준 차액','claimed'],
  ['미달 반환','refunds'],['금고 잔액','vaultBalance']];
// The transaction behind each number, newest first among the labels that apply.
function source(which, field, transactions) {
  const deposit = which === 'failure' ? ['미달 9대 예치'] : ['20번째 예치','추가 18대 예치','첫 구매자 1대 예치'];
  let labels = which === 'failure' ? ['미달 전액 반환',...deposit] : ['추가 구매자 차액 청구','첫 구매자 차액 청구','성사 회차 정산',...deposit];
  if (field === 'deposited') labels = deposit;
  else if (which === 'success' && ['seller','fee','refunds'].includes(field)) labels = ['성사 회차 정산',...deposit];
  return labels.map(l => transactions.find(t => t.label === l)).find(Boolean);
}

function Past({ data, state, refresh }) {
  const { success:s, failure:f } = data.rounds;
  const cell = (which, field) => {
    const r = data.rounds[which], tx = source(which, field, data.transactions);
    // The 400 came back as two payouts: 20 to the first buyer and 380 to the later one.
    if (which === 'success' && field === 'claimed') {
      const claims = [['20 청구','첫 구매자 차액 청구'],['380 청구','추가 구매자 차액 청구']]
        .map(([text,label]) => { const claim = data.transactions.find(t => t.label === label);
          return claim && <a key={label} href={claim.href} target="_blank" rel="noreferrer" title={claim.label}>{text}</a>; });
      if (claims.every(Boolean)) return <span className="claims">{claims}</span>;
    }
    const href = field === 'vaultBalance' ? explorer('address', r.vault) : tx?.href ?? explorer('address', r.address);
    return <a href={href} target="_blank" rel="noreferrer" title={field === 'vaultBalance' ? '금고 계정' : tx?.label}>{r[field]}</a>;
  };
  const live = state === 'live' ? 'devnet에서 읽음' : state === 'loading' ? 'devnet에서 읽는 중' : 'devnet 연결 지연 · 마지막 기록';
  const card = (name, r, ok, result) => <li className="past">
    <div className="pastHead"><h3>{name}</h3><span className={'chip' + (ok ? '' : ' off')}>{ok ? '성사' : '미달'}</span></div>
    <p className="pastResult">{result}</p>
    <div className="bar small" role="img" aria-label={`${r.cap}대 중 ${r.total}대`}><i className={ok ? '' : 'short'} style={{width:(r.total/r.cap*100)+'%'}}/></div>
    <p className="muted">{r.total}대 · {kst(r.deadline, false)} 마감</p>
  </li>;
  return <section className="detail" id="past" aria-labelledby="past-title"><div className="wrap">
    <h2 id="past-title">지난 회차</h2>
    <ul className="pastList">
      {card('1회차', s, true, <>최종 <b>{s.price} USDC</b></>)}
      {card('2회차', f, false, data.open?.filming && f.closed && !f.paid
        ? <><b>{f.back} USDC</b> 반환 대기</> : <><b>{f.refunds} USDC</b> 전액 반환</>)}
    </ul>
    <div className="books">
      <div><h3 className="sub">장부 <span className="muted">USDC</span></h3>
      <table className="book">
        <thead><tr><th scope="col">항목</th><th scope="col">1회차</th><th scope="col">2회차</th></tr></thead>
        <tbody>{money.map(([name,k]) => <tr key={k} data-row={k}><th scope="row">{name}</th><td>{cell('success',k)}</td><td>{cell('failure',k)}</td></tr>)}</tbody></table></div>
      <div className="txs"><h3 className="sub">거래 {data.transactions.length}건</h3>
        <ol>{data.transactions.map(t => <li key={t.signature}><a href={t.href} target="_blank" rel="noreferrer"><span>{t.label}</span><code>{short(t.signature)}</code></a></li>)}</ol></div>
    </div>
    <p className="readout" role="status"><i className={'dot' + (state === 'live' ? ' on' : '')}/>{live} · 슬롯 {data.slot.toLocaleString('en-US')}
      <button className="textBtn" disabled={state === 'loading'} onClick={refresh}>다시 읽기</button>
      <a href={explorer('address',data.programId)} target="_blank" rel="noreferrer">프로그램</a></p>
  </div></section>;
}

// Phone only: the order button stays reachable while the order column is off screen.
function Dock({ data }) {
  const r = onSale(data), [hidden,setHidden] = useState(true);
  useEffect(() => {
    const target = document.getElementById('order');
    if (!target) return;
    const seen = new IntersectionObserver(([e]) => setHidden(e.isIntersecting));
    seen.observe(target);
    return () => seen.disconnect();
  },[r?.address]);
  if (!r || r.full) return null;
  return <div className="dock" data-hidden={hidden || undefined}>
    <p><b>{r.total}</b>/{r.cap}대 · {r.price} USDC</p>
    <a className="btn" href="#order">주문하기</a>
  </div>;
}

function App() {
  const { data, state, refresh } = useRounds();
  const wallet = useWallet();
  const [version,setVersion] = useState(0);
  const ordered = useCallback(() => { refresh(); setVersion(v => v + 1); },[refresh]);
  const r = data && onSale(data);
  const labels = data ? { ...(r ? { [r.address]: '이번 회차' } : {}), [data.rounds.success.address]: '1회차', [data.rounds.failure.address]: '2회차',
    ...(data.open?.filming ? { [data.open.round]: '이번 회차' } : {}) } : {};
  return <>
    <p className="notice" id="top">Solana devnet 시험 서비스 · 시험용 USDC</p>
    <header className="head"><div className="wrap"><a className="brand" href="#top">모아주문</a>
      <nav aria-label="바로 가기"><a href="#order">이번 회차</a><a href="#past">지난 회차</a></nav></div></header>
    <p className="notice intro">모아주문은 공동주문 대금을 판매자 대신 솔라나 프로그램이 맡아 두는 서비스입니다. 최소 수량이 안 모이면 구매자가 직접 전액을 되찾고, 많이 모여 값이 내려가면 먼저 산 사람도 차액을 돌려받습니다. 이 화면은 솔라나 devnet(시험용 USDC)에서 실제로 돌린 결과입니다. <a href="https://github.com/crypto-mma/moajumun" target="_blank" rel="noreferrer">코드 보기 (GitHub)</a> · <a href="https://youtu.be/r58C_Qwjqp4" target="_blank" rel="noreferrer">41초 영상</a></p>
    <main>{data ? <>
      <div className="wrap"><section className="product" aria-labelledby="product-title"><Gallery/>
        <div className="side"><Buy data={data} wallet={wallet} onOrdered={ordered}/>
          <MyOrders wallet={wallet} featured={r?.address} labels={labels} version={version} onChange={refresh}/></div></section></div>
      <Tabs/><Info data={data}/><Past data={data} state={state} refresh={refresh}/><Dock data={data}/>
    </> : <p className="wrap loading" role="status">{state === 'unavailable' ? 'devnet에서 공동주문을 읽을 수 없습니다. 잠시 뒤 다시 여세요.' : '공동주문을 읽는 중입니다.'}</p>}</main>
    <footer className="foot"><div className="wrap"><span>모아주문 · 팀 WON</span><span>Solana devnet · 시험용 USDC</span></div></footer>
  </>;
}
createRoot(document.getElementById('root')).render(<App/>);
