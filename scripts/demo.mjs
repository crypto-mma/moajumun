import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { setTimeout as wait } from 'node:timers/promises';
import { act, chainTime, cluster, connection, explorer, prepare, rpc, snapshot } from '../lib/chain.mjs';

const interactive = process.argv.includes('--prepare');
const seconds = Number(process.env.DEMO_SECONDS ?? (interactive ? 80 : 25));
if (!Number.isSafeInteger(seconds) || seconds < 15) throw new Error('DEMO_SECONDS는 15 이상의 정수입니다.');
const session = await prepare(seconds);
if (interactive) {
  console.log('19대 회차가 준비됐습니다. 마감 전 화면에서 주문하세요.');
} else {
  await act(session,'deposit');
  const filled = await snapshot(session);
  assert.equal(filled.rounds.success.back,'20');
  while (await chainTime() < session.deadline) await wait(500);
  await act(session,'settle');
  await act(session,'claim');
  await act(session,'claimBulk');
  await act(session,'refund');
  const end = await snapshot(session);
  const { success: ok, failure: fail } = end.rounds;
  assert.deepEqual([ok.total,ok.deposited,ok.seller,ok.fee,ok.claimed,ok.pending,ok.vaultBalance],
    [20,'2,000','1,584','16','400','0','0']);
  assert.deepEqual([fail.total,fail.deposited,fail.refunds,fail.vaultBalance],[9,'900','900','0']);
  assert.deepEqual(session.transactions.at(-1).balances, {
    '판매사':'1,584','수수료':'16','첫 구매자':'20','추가 구매자':'380','미달 구매자':'900','성사 금고':'0','미달 금고':'0'
  });
  console.log('검증 완료 · 2,000 = 1,584 + 16 + 400 / 900 전액 반환');
  if (process.argv.includes('--report')) {
    const info = JSON.parse(execFileSync('solana',['program','show',session.programId,'-u',rpc,'-k','keys/deployer.json','--output','json'],{encoding:'utf8'}));
    const lines = ['# 시험용 USDC 공동주문 실행 기록',''];
    if (cluster === 'local') {
      lines.push('**실행 환경은 로컬 validator입니다.**','');
      lines.push('로컬 validator에서 확인한 프로그램의 마지막 배포 슬롯은 '+info.lastDeploySlot+'입니다. 탐색기 링크는 해당 원장이 '+rpc+'에서 실행 중일 때 사용할 수 있습니다.','');
    }
    lines.push('네트워크 `'+cluster+'` · genesis hash `'+await connection.getGenesisHash()+'`','',
      'Program ID `'+session.programId+'` · upgrade authority `'+info.authority+'`','',
      '시험용 mint `'+session.mint+'` (SPL Token, 소수 6자리)','',
      '| 회차 | 계정 | 금고 |','|---|---|---|',
      ...Object.entries(end.rounds).map(([k,v])=>'| '+(k==='success'?'성사':'미달')+' | `'+v.address+'` | `'+v.vault+'` |'),'',
      '| 역할 | 지갑 |','|---|---|',...Object.entries(session.people).map(([k,v])=>'| '+k+' | `'+v+'` |'),'',
      '## 거래별 확인된 토큰 잔액','',
      '수량 단위는 시험용 USDC입니다. 대시는 해당 계정을 생성하기 전입니다. 각 행은 거래 확인 후 RPC에서 읽었습니다.','',
      '| 실행 | 서명 및 탐색기 | 판매사 | 수수료 | 첫 구매자 | 추가 구매자 | 미달 구매자 | 성사 금고 | 미달 금고 |',
      '|---|---|---:|---:|---:|---:|---:|---:|---:|',
      ...session.transactions.map(t=>'| '+t.label+' | ['+t.signature+']('+explorer(t.signature)+') | '+Object.values(t.balances).join(' | ')+' |'),'',
      '20대의 예치 합계 2,000에서 판매사 1,584, 수수료 16, 구매자 차액 400을 지급했습니다. 9대의 예치 합계 900은 미달 구매자가 단독 서명한 반환 거래로 회수했습니다. 두 금고의 마지막 잔액은 0입니다.','');
    mkdirSync('docs',{recursive:true});
    writeFileSync(`docs/${cluster}-run.md`,lines.join('\n'));
    if (cluster === 'devnet') {
      const { tag, programId, mint, ids, people, transactions } = session;
      const published = { tag, programId, mint, ids, people,
        transactions: transactions.map(({ label, signature }) => ({ label, signature })) };
      writeFileSync('docs/devnet-session.json', JSON.stringify(published,null,2)+'\n');
    }
  }
}
