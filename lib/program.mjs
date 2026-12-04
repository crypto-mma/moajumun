import { existsSync, readFileSync } from 'node:fs';
import { buyerInstructions } from './buyer-instructions.mjs';
import { buyerOrder, roundAccounts } from './round-addresses.mjs';
import anchor from '@coral-xyz/anchor';
import { PublicKey, SystemProgram } from '@solana/web3.js';
import { TOKEN_PROGRAM_ID, getAssociatedTokenAddressSync } from '@solana/spl-token';

const { BN, Program } = anchor;
const builtIdl = 'target/idl/group_order.json';
export const idl = JSON.parse(readFileSync(existsSync(builtIdl) ? builtIdl : 'live/group_order.json', 'utf8'));
export const programId = new PublicKey(idl.address);
export const bn = value => new BN(String(value));
export const UNIT = 1_000_000n;
export const TIERS = [{ minimum: bn(10), price: bn(100n * UNIT) }, { minimum: bn(20), price: bn(80n * UNIT) }];
export const ata = (owner, mint) => getAssociatedTokenAddressSync(mint, owner);
export const orderAddress = (round, buyer) => buyerOrder(programId, round, buyer);
export const addresses = (seller, mint, id) => roundAccounts(programId, seller, mint, id);

export function instructions(connection) {
  const program = new Program(idl, { connection });
  const systemProgram = SystemProgram.programId;
  const tokenProgram = TOKEN_PROGRAM_ID;
  const buyer = buyerInstructions(program);
  return {
    program,
    open(r, seller, feeOwner, id, deadline, tiers = TIERS, cap = 50, feeBps = 100) {
      return program.methods.openRound(bn(id), bn(deadline), tiers, bn(cap), feeBps, feeOwner)
        .accountsStrict({ ...r, seller, systemProgram, tokenProgram }).instruction();
    },
    deposit(r, owner, n) { return buyer.deposit(r,owner,bn(n)); },
    settle(r, seller, feeOwner) {
      return program.methods.settle().accountsStrict({ ...r, tokenProgram,
        sellerToken: ata(seller, r.mint), feeToken: ata(feeOwner, r.mint) }).instruction();
    },
    payout:buyer.payout
  };
}
