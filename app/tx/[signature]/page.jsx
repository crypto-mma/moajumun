import { connection, cluster, explorer, formatUnits } from '../../../lib/chain.mjs';

export const dynamic = 'force-dynamic';

export default async function Receipt({ params }) {
  const {signature} = await params;
  let entry = null;
  if (/^[1-9A-HJ-NP-Za-km-z]{80,90}$/.test(signature)) {
    entry = await connection.getParsedTransaction(signature,{commitment:'confirmed',maxSupportedTransactionVersion:0});
  }
  if (!entry) return <main><header className="hero"><h1>거래를 찾을 수 없습니다</h1></header><a href="/">회차로 돌아가기</a></main>;
  const meta = entry.meta;
  const accounts = entry.transaction.message.accountKeys;
  const signers = accounts.filter(a=>a.signer);
  const before = new Map(meta.preTokenBalances.map(t=>[t.accountIndex,t.uiTokenAmount.amount]));
  return <main className="receipt"><header className="hero"><div><h1>거래 확인서</h1><p className="slot">{cluster==='local'?'로컬 validator':'Solana Devnet'}, 슬롯 {entry.slot}</p></div><a className="button secondary" href="/">회차로 돌아가기</a></header>
  <section className="card"><h2>{meta.err?'거래 실패':'거래 성공'}</h2><dl><dt>거래 서명</dt><dd><code>{signature}</code></dd>
  <dt>서명 지갑 {signers.length}개</dt><dd>{signers.map(a=><code key={a.pubkey.toBase58()}>{a.pubkey.toBase58()} </code>)}</dd>
  <dt>네트워크 수수료</dt><dd>{meta.fee.toLocaleString('en-US')} lamports</dd></dl>
  <h3>거래에 포함된 토큰 계정</h3><table className="balances"><thead><tr><th>계정</th><th>거래 전 USDC</th><th>거래 후 USDC</th></tr></thead><tbody>
  {meta.postTokenBalances.map(t=><tr key={t.accountIndex}><th><code>{accounts[t.accountIndex].pubkey.toBase58()}</code></th><td>{formatUnits(before.get(t.accountIndex)??0)}</td><td>{formatUnits(t.uiTokenAmount.amount)}</td></tr>)}</tbody></table>
  <a className="explorer" href={explorer(signature)} target="_blank" rel="noreferrer">Solana Explorer에서 열기 ↗</a></section></main>;
}
