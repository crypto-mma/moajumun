import { act, browserPurchase, cluster, displaySession, manifest, prepare, snapshot } from '../../../lib/chain.mjs';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
const json = (data,status = 200) => Response.json(data,{ status, headers:{ 'Cache-Control':'no-store' } });

export async function GET() {
  try {
    const s = displaySession();
    return json(s ? { ...(await snapshot(s)), tag:s.tag } : { cluster, rounds:null });
  } catch {
    return json({ error:'회차를 읽을 수 없습니다. validator와 회차 준비 상태를 확인하세요.' },503);
  }
}

export async function POST(request) {
  const host = request.headers.get('host');
  const origin = request.headers.get('origin');
  if (!host || !/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host) ||
      origin !== 'http://' + host || !request.headers.get('content-type')?.startsWith('application/json')) {
    return json({ error:'로컬 시연 화면에서 실행하세요.' },403);
  }
  if (globalThis.groupOrderBusy) return json({error:'먼저 보낸 거래를 확인하고 있습니다.'},409);
  globalThis.groupOrderBusy = true;
  try {
    const body = await request.json();
    const { action, tag } = body;
    let session = manifest();
    if (action === 'prepare') {
      session = await prepare(80);
    } else {
      if (!session || tag !== session.tag) return json({error:'회차가 바뀌었습니다. 새로고침하세요.'},409);
      if (action==='walletDraft'||action==='walletSend') return json(await browserPurchase(session,body));
      if (!['deposit','settle','claim','claimBulk','refund'].includes(action)) return json({error:'알 수 없는 작업입니다.'},400);
      await act(session,action);
    }
    return json({ ...(await snapshot(session)), tag:session.tag });
  } catch (err) {
    console.error(err.message);
    return json({error:'거래가 완료되지 않았습니다. 회차 상태와 시험용 SOL 잔액을 확인하세요.'},409);
  } finally { globalThis.groupOrderBusy = false; }
}
