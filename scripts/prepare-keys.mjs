import { lstatSync, mkdirSync, symlinkSync } from 'node:fs';
import { key } from '../lib/keys.mjs';

key('deployer');
key('program');
mkdirSync('target/deploy',{recursive:true});
const target = 'target/deploy/group_order-keypair.json';
try { lstatSync(target); } catch(e) {
  if(e.code!=='ENOENT') throw e;
  symlinkSync('../../keys/program.json',target);
}
