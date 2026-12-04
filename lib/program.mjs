import { existsSync, readFileSync } from 'node:fs';
import { buyerInstructions } from './buyer-instructions.mjs';
import { buyerOrder, roundAccounts } from './round-addresses.mjs';
import anchor from '@coral-xyz/anchor';
import { PublicKey, SystemProgram } from '@solana/web3.js';
import { TOKEN_PROGRAM_ID, createAssociatedTokenAccountIdempotentInstruction, getAssociatedTokenAddressSync } from '@solana/spl-token';

const { BN, Program } = anchor;
const builtIdl = 'target/idl/group_order.json';
export const idl = JSON.parse(readFileSync(existsSync(builtIdl) ? builtIdl : 'live/group_order.json', 'utf8'));
export const programId = new PublicKey(idl.address);
const constant = name => idl.constants?.find(c => c.name === name)?.value;
// The program fixes new rounds to these terms; older IDLs fall back to the same values.
export const TREASURY = new PublicKey(constant('TREASURY') ?? '9wu8kFJpW3PBbpKAikdsRnhf7fisW28AosDfDmReDbTM');
export const FEE_BPS = Number(constant('FEE_BPS') ?? 100);
export const bn = value => new BN(String(value));
export const UNIT = 1_000_000n;
export const TIERS = [{ minimum: bn(10), price: bn(100n * UNIT) }, { minimum: bn(20), price: bn(80n * UNIT) }];
export const ata = (owner, mint) => getAssociatedTokenAddressSync(mint, owner);
export const orderAddress = (round, buyer) => buyerOrder(programId, round, buyer);
export const addresses = (seller, mint, id) => roundAccounts(programId, seller, mint, id);

// Tier boundaries where the whole order is worth less after the price drop:
// next.minimum × next.price < (next.minimum − 1) × previous price. The program allows them.
export function tierCliffs(tiers) {
  return tiers.slice(1).flatMap((t, i) => {
    const n = BigInt(t.minimum.toString()), price = BigInt(t.price.toString()), before = BigInt(tiers[i].price.toString());
    const after = n * price, below = (n - 1n) * before;
    return after < below ? [{ minimum: n, before: below, after }] : [];
  });
}
const warned = new Set();
function warnTierCliffs(tiers) {
  for (const c of tierCliffs(tiers)) {
    const note = `단가표 경고: ${c.minimum}대가 되면 총매출이 ${c.minimum - 1n}대일 때 ${c.before}에서 ${c.after}(최소 단위)로 줄어듭니다. 원가가 이 수량에서 실제로 내려갈 때만 이 단가를 쓰세요.`;
    if (!warned.has(note)) { warned.add(note); console.warn(note); }
  }
}

// What a buyer signs alone. settle needs no seller: missing seller or treasury token
// accounts are recreated in the same transaction at the buyer's expense.
export async function payoutSteps(ix, action, accounts, round, buyer, exists) {
  const steps = [];
  const ensure = async owner => {
    const account = ata(owner, round.mint);
    if (!(await exists(account))) steps.push(createAssociatedTokenAccountIdempotentInstruction(buyer, account, owner, round.mint));
  };
  if (action === 'settle') {
    await ensure(round.seller);
    await ensure(round.feeOwner);
    steps.push(await ix.settle(accounts, round.seller, round.feeOwner));
  } else {
    await ensure(buyer);
    steps.push(await ix.payout(action === 'claim' ? 'claimDifference' : 'refund', accounts, buyer));
  }
  return steps;
}

export function instructions(connection) {
  const program = new Program(idl, { connection });
  const systemProgram = SystemProgram.programId;
  const tokenProgram = TOKEN_PROGRAM_ID;
  const buyer = buyerInstructions(program);
  return {
    program,
    open(r, seller, feeOwner, id, deadline, tiers = TIERS, cap = 50, feeBps = FEE_BPS) {
      warnTierCliffs(tiers);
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
