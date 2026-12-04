'use client';

import { Header, Round, Ledger, network, short } from './OrderSheet';
import Wallet from './Wallet';
import { useCallback, useEffect, useRef, useState } from 'react';

// The demo buttons, in the order the video presses them. Only the next one is filled.
function steps(rounds) {
  if (!rounds) return [{ id:'prepare', label:'새 시연 시작', note:'19대 회차와 9대 회차를 엽니다', enabled:true, done:false }];
  const s = rounds.success, f = rounds.failure;
  return [
    { id:'deposit', label:'주문 한 건 넣기', note: s.total < s.cap ? `${s.total+1}번째 기기` : `${s.total}대 모임`,
      enabled: !s.closed && s.total < s.cap, done: s.total >= s.cap },
    { id:'settle', label:'정산 실행', note: s.closed ? '누구나 실행할 수 있습니다' : '마감 뒤 열립니다',
      enabled: s.closed && s.funded && !s.settled, done: s.settled },
    { id:'claim', label: s.back !== '0' ? `${s.back} USDC 차액 청구` : '차액 청구', note:'첫 구매자',
      enabled: s.settled && !s.paid, done: s.paid },
    { id:'refund', label:`${f.back} USDC 반환 받기`, note:'미달 구매자',
      enabled: f.closed && !f.funded && !f.paid, done: f.paid },
    { id:'claimBulk', label: s.paid && !s.bulkPaid ? `${s.pending} USDC 추가 구매자 청구` : '추가 구매자 차액 청구', note:'추가 구매자',
      enabled: s.settled && s.paid && !s.bulkPaid, done: s.bulkPaid },
    { id:'prepare', label:'새 시연 시작', note:'새 회차 두 개를 엽니다', enabled:true, done:false }
  ];
}

function Tools({ rounds, busy, error, run }) {
  const list = steps(rounds);
  const s = rounds?.success;
  const waiting = s && !s.closed && s.total >= s.cap;
  const next = waiting ? null : list.find(x => x.enabled && !x.done)?.id;
  const status = busy ? (busy === 'prepare' ? '두 회차와 시험용 토큰을 준비하고 있습니다.' : '체인에서 거래를 확인하고 있습니다.')
    : waiting ? `마감까지 ${Math.max(0,s.deadline-s.now)}초. 마감되면 정산을 실행할 수 있습니다.` : '';
  return <aside className="tools" aria-labelledby="tools-title">
    <h2 id="tools-title">시연 도구</h2>
    <p className="toolsNote">시험용 지갑이 로컬 API로 서명합니다.</p>
    <ol>{list.map(x => {
      const isNext = x.id === next, running = busy === x.id;
      return <li key={x.id} className={x.done ? 'done' : ''}>
        <button className={isNext ? 'button' : 'step'} disabled={!!busy || !x.enabled} onClick={() => run(x.id)} aria-current={isNext ? 'step' : undefined}>
          <span>{running ? '확인 중…' : x.label}</span><small>{x.done ? '완료' : x.note}</small></button></li>;
    })}</ol>
    <p className="toolsStatus" role="status">{status}</p>
    {error && <p className="toolsError" role="alert">{error}</p>}
  </aside>;
}

export default function Dashboard() {
  const [data,setData] = useState(null), [busy,setBusy] = useState(''), [error,setError] = useState('');
  const inFlight = useRef(false), reading = useRef(false), revision = useRef(0);
  const refresh = useCallback(async () => {
    if (inFlight.current || reading.current) return;
    reading.current = true;
    const version = revision.current;
    try {
      const res = await fetch('/api/demo',{ cache:'no-store' }), value = await res.json();
      if (version !== revision.current || inFlight.current) return;
      if (res.ok) { setData(value); } else { setError(value.error); }
    } catch { if (!inFlight.current) setError('로컬 API에 연결할 수 없습니다.'); }
    finally { reading.current = false; }
  },[]);
  useEffect(()=>{ refresh(); const t = setInterval(refresh,data?.cluster==='devnet'?3000:1000); return ()=>clearInterval(t); },[refresh,data?.cluster]);
  async function run(action) {
    if (inFlight.current) return;
    inFlight.current = true; revision.current++; setBusy(action); setError('');
    try {
      const res = await fetch('/api/demo',{ method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,tag:data?.tag}) });
      const value = await res.json();
      if (!res.ok) throw new Error(value.error);
      setData(value);
    } catch(e) { setError(e.message); }
    finally { inFlight.current=false; setBusy(''); }
  }
  const rounds = data?.rounds;
  return <>
    <Header data={data}/>
    <div className="page">
      <main id="rounds">
        {rounds ? <>
          <Round key={data.tag + 's'} r={rounds.success} success transactions={data.transactions}/>
          <Round key={data.tag + 'f'} r={rounds.failure} transactions={data.transactions}/>
          <p className="shipping">배송은 판매사 책임이며 이 프로그램이 보장하지 않습니다.</p>
        </> : <p className="empty">{data ? '새 시연을 시작하면 19대 회차와 9대 회차가 열립니다.' : '회차를 읽는 중입니다.'}</p>}
      </main>
      <Tools rounds={rounds} busy={busy} error={error} run={run}/>
    </div>
    {rounds && <div className="lower">
      <Ledger rounds={rounds} transactions={data.transactions}/>
      <Wallet session={data} refresh={refresh}/>
      <footer><span>{network(data.cluster)}</span><code title={data.programId}>Program {short(data.programId)}</code></footer>
    </div>}
  </>;
}
