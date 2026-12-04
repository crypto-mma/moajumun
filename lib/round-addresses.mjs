import { PublicKey } from '@solana/web3.js';
import { Buffer } from 'buffer';

export function buyerOrder(programId, round, buyer) {
  return PublicKey.findProgramAddressSync([Buffer.from('order'), round.toBuffer(), buyer.toBuffer()], programId)[0];
}

export function roundAccounts(programId, seller, mint, id) {
  const number = Buffer.alloc(8);
  number.writeBigUInt64LE(BigInt(id));
  const [round] = PublicKey.findProgramAddressSync([Buffer.from('round'), seller.toBuffer(), number], programId);
  const [vault] = PublicKey.findProgramAddressSync([Buffer.from('vault'), round.toBuffer()], programId);
  return { round, mint, vault };
}
