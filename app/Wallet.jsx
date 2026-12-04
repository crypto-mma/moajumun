'use client';
import { useRef, useState } from 'react';

export default function Wallet({ session, refresh }) {
  const adapter = useRef(null);
  const [address,setAddress] = useState(''), [busy,setBusy] = useState(false), [note,setNote] = useState('');
  const role = Object.entries(session.buyers).find(([,key])=>key===address)?.[0];
  const round = session.rounds[role==='refund'?'failure':'success'];
  async function request(body) {
    const res = await fetch('/api/demo',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({tag:session.tag,...body})});
    const value = await res.json();
    if (!res.ok) throw new Error(value.error);
    return value;
  }
  async function execute(action) {
    setBusy(true); setNote('');
    try {
      if (action==='connect') {
        const { PhantomWalletAdapter } = await import('@solana/wallet-adapter-phantom');
        if (!adapter.current) adapter.current = new PhantomWalletAdapter();
        if (adapter.current.readyState!=='Installed') throw new Error('이 브라우저에서 Phantom을 찾을 수 없습니다.');
        await adapter.current.connect();
        setAddress(adapter.current.publicKey.toBase58());
      } else if (action==='disconnect') {
        await adapter.current.disconnect(); setAddress('');
      } else {
        const { Transaction } = await import('@solana/web3.js');
        const input = { address, operation:action };
        const { bytes } = await request({action:'walletDraft',...input});
        const signed = await adapter.current.signTransaction(Transaction.from(Uint8Array.from(bytes)));
        await request({action:'walletSend',...input,bytes:Array.from(signed.serialize())});
        setNote('체인에서 거래를 확인했습니다.'); await refresh();
      }
    } catch(e) { setNote(e.message); } finally { setBusy(false); }
  }
  const paid = role==='bulk'?round.bulkPaid:round.paid;
  return <details className="wallet"><summary>브라우저 지갑으로 참여</summary>
    <p>Phantom에서 이 시연의 시험용 구매자 계정을 선택하세요. 연결된 계정이 직접 서명합니다.</p>
    <div className="actions"><button className="button secondary" disabled={busy} onClick={()=>execute(address?'disconnect':'connect')}>{address?'지갑 연결 해제':'Phantom 연결'}</button>
    {address && <code>{address.slice(0,6)}…{address.slice(-6)}</code>}
    {role==='bulk' && !round.closed && <button className="button" disabled={busy||round.total>=round.cap} onClick={()=>execute('deposit')}>1대 예치</button>}
    {role && round.closed && (round.settled||!round.funded) && <button className="button" disabled={busy||paid} onClick={()=>execute(role==='refund'?'refund':'claim')}>{role==='refund'?'전액 반환':'차액 청구'}</button>}</div>
    {(note || (address&&!role)) && <p role="status">{note || '이 회차의 시험용 구매자 계정으로 전환하세요.'}</p>}</details>;
}
