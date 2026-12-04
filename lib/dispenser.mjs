import { PublicKey, SystemProgram, Transaction, TransactionInstruction } from '@solana/web3.js';
import { AccountLayout, ACCOUNT_SIZE, TOKEN_PROGRAM_ID, createAssociatedTokenAccountIdempotentInstruction,
  getAssociatedTokenAddressSync } from '@solana/spl-token';

export const dispenserId = new PublicKey('t5ApcCwWqK8YNeFi16A1b6gzvJWb9axJxdhshQd2av7');
export const orderBytes = 81;
const meta = (pubkey, isWritable = false, isSigner = false) => ({ pubkey, isSigner, isWritable });

export function grantAccounts(mint, buyer) {
  const derive = (...seeds) => PublicKey.findProgramAddressSync(seeds, dispenserId)[0];
  const config = derive(Buffer.from('grant'), mint.toBuffer());
  return { config, vault: getAssociatedTokenAddressSync(mint, config, true),
    destination: getAssociatedTokenAddressSync(mint, buyer),
    receipt: derive(Buffer.from('received'), config.toBuffer(), buyer.toBuffer()) };
}

function instruction(op, amount, keys) {
  const data = Buffer.alloc(9);
  data[0] = op;
  data.writeBigUInt64LE(amount, 1);
  return new TransactionInstruction({ programId: dispenserId, keys, data });
}

export function configureGrant(mint, authority, amount, update = false) {
  const { config } = grantAccounts(mint, authority);
  return instruction(update ? 2 : 0, amount, [meta(authority,true,true), meta(mint), meta(config,true), meta(SystemProgram.programId)]);
}

export function claimGrant(mint, buyer, amount) {
  const { config, vault, destination, receipt } = grantAccounts(mint, buyer);
  return [createAssociatedTokenAccountIdempotentInstruction(buyer, destination, buyer, mint),
    instruction(1, amount, [meta(buyer,true,true), meta(mint), meta(config), meta(SystemProgram.programId),
      meta(receipt,true), meta(vault,true), meta(destination,true), meta(TOKEN_PROGRAM_ID)])];
}

export async function quoteGrant(connection, mint, buyer, order) {
  const { config, receipt, vault, destination } = grantAccounts(mint, buyer);
  const [accounts, rents, latest] = await Promise.all([
    connection.getMultipleAccountsInfo([config, receipt, vault, destination, order, buyer]),
    Promise.all([1, ACCOUNT_SIZE, orderBytes, 0].map(n => connection.getMinimumBalanceForRentExemption(n))),
    connection.getLatestBlockhash()
  ]);
  const [settings, record, funds, ata, existingOrder, payer] = accounts;
  if (!settings?.owner.equals(dispenserId) || settings.data.length !== 8 || !funds?.owner.equals(TOKEN_PROGRAM_ID))
    throw new Error('지급 금고를 확인할 수 없습니다.');
  const amount = settings.data.readBigUInt64LE();
  const representative = new Transaction({feePayer:buyer, recentBlockhash:latest.blockhash}).add(...claimGrant(mint,buyer,amount));
  const fee = (await connection.getFeeForMessage(representative.compileMessage())).value;
  if (fee === null) throw new Error('devnet 수수료를 다시 확인해 주세요.');
  const received = record?.owner.equals(dispenserId) ?? false;
  // Both the claim and the subsequent order are signed once by this wallet.
  const orderRent = existingOrder?.owner.equals(SystemProgram.programId) || !existingOrder
    ? Math.max(0, rents[2] - (existingOrder?.lamports ?? 0)) : 0;
  const orderSol = orderRent + fee + rents[3];
  const required = orderSol + fee + Math.max(0, rents[0] - (record?.lamports ?? 0)) + (ata ? 0 : rents[1]);
  return { amount, received, empty: AccountLayout.decode(funds.data).amount < amount,
    required, orderSol, sol: payer?.lamports ?? 0 };
}

export const showSol = lamports => (Math.ceil(lamports / 1000) / 1e6).toString();
