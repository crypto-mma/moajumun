import { build } from 'esbuild';
import { cp, mkdir, readFile, writeFile, copyFile } from 'node:fs/promises';
import { Connection } from '@solana/web3.js';
import anchor from '@coral-xyz/anchor';
import { readSession } from '../lib/read-session.mjs';
import { readCurrent } from '../lib/current-round.mjs';

const output = 'dist/live';
const rpc = process.env.PUBLIC_DEVNET_RPC || 'https://api.devnet.solana.com';
if (new URL(rpc).protocol !== 'https:') throw new Error('공개 devnet HTTPS RPC가 필요합니다.');
const connection = new Connection(rpc,'finalized');
if (await connection.getGenesisHash() !== 'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG') throw new Error('Devnet RPC를 확인하세요.');
const session = JSON.parse(await readFile('docs/devnet-session.json','utf8'));
const idl = JSON.parse(await readFile('live/group_order.json','utf8'));
const program = new anchor.Program(idl,{connection});
const open = JSON.parse(await readFile('docs/open-round.json','utf8'));
const snapshot = await readSession(connection,program,session,'devnet','finalized');
// The round on sale, read the same way the page reads it; null when no round takes orders.
snapshot.current = await readCurrent(connection,program,session,open.round,'finalized');
await mkdir(output+'/fonts',{recursive:true});
const fonts = 'node_modules/pretendard/dist/web/variable/';
await build({entryPoints:['live/dashboard.jsx'],outfile:output+'/app.js',bundle:true,minify:true,
  format:'esm',platform:'browser',jsx:'automatic',inject:['live/buffer.mjs'],
  define:{DEVNET_RPC:JSON.stringify(rpc),'process.env.NODE_ENV':'"production"','process.env.ANCHOR_BROWSER':'"true"'}});
await Promise.all([
  copyFile('live/index.html',output+'/index.html'), copyFile('live/ledger.css',output+'/style.css'),
  // Pretendard from npm, served beside the page so a recording never waits on a CDN.
  // The whole font, not the dynamic subsets: those leave out U+2212 and about 2,300 other glyphs.
  copyFile(fonts+'pretendardvariable.css',output+'/fonts/pretendard.css'),
  cp(fonts+'woff2',output+'/fonts/woff2',{recursive:true}),
  copyFile('docs/devnet-session.json',output+'/session.json'), copyFile('docs/open-round.json',output+'/open-round.json'),
  writeFile(output+'/snapshot.json',JSON.stringify(snapshot)+'\n')
]);
const c = snapshot.current.round;
console.log('공개 장부 빌드 · finalized 슬롯 '+snapshot.slot+' · '+(c ? '진행 중 회차 '+c.address+' '+c.total+'/'+c.cap+'대' : '진행 중 회차 없음')+' · '+output);
