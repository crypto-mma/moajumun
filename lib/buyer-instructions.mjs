import { SystemProgram } from '@solana/web3.js';
import { TOKEN_PROGRAM_ID, getAssociatedTokenAddressSync } from '@solana/spl-token';
import { buyerOrder } from './round-addresses.mjs';

export function buyerInstructions(program) {
  const accounts = (round,buyer) => ({...round,buyer,
    order:buyerOrder(program.programId,round.round,buyer),tokenProgram:TOKEN_PROGRAM_ID});
  return {
    deposit(round,buyer,quantity) {
      return program.methods.deposit(quantity).accountsStrict({...accounts(round,buyer),
        source:getAssociatedTokenAddressSync(round.mint,buyer),systemProgram:SystemProgram.programId}).instruction();
    },
    payout(method,round,buyer,overrides={}) {
      return program.methods[method]().accountsStrict({...accounts(round,buyer),
        destination:getAssociatedTokenAddressSync(round.mint,buyer),...overrides}).instruction();
    }
  };
}
