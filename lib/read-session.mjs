import { PublicKey, SYSVAR_CLOCK_PUBKEY } from '@solana/web3.js';
import { AccountLayout, TOKEN_PROGRAM_ID } from '@solana/spl-token';
import { buyerOrder, roundAccounts } from './round-addresses.mjs';

export function formatUnits(raw) {
  const n = BigInt(raw.toString());
  const frac = String(n % 1_000_000n).padStart(6, '0').replace(/0+$/, '');
  return (n / 1_000_000n).toLocaleString('en-US') + (frac ? '.' + frac : '');
}
// One bank slot for both rounds, their vaults, buyer orders and the chain clock.
export async function readSession(connection, program, s, cluster, commitment = 'confirmed') {
  if (program.programId.toBase58() !== s.programId) throw new Error('회차의 프로그램 ID가 일치하지 않습니다.');
  const pk = text => new PublicKey(text);
  const groups = ['success','failure'].map(which => {
    const round = roundAccounts(program.programId, pk(s.people.seller), pk(s.mint), s.ids[which]);
    const buyer = pk(s.people[which === 'success' ? 'first' : 'refund']);
    return { which, round, buyer, keys: [round.round, round.vault,
      buyerOrder(program.programId, round.round, buyer), buyerOrder(program.programId, round.round, pk(s.people.bulk))] };
  });
  const keys = [...groups.flatMap(g => g.keys), SYSVAR_CLOCK_PUBKEY];
  const response = await connection.getMultipleAccountsInfoAndContext(keys, commitment);
  const now = Number(response.value.at(-1).data.readBigInt64LE(32));
  const out = {};
  for (const [index, {which, round, buyer}] of groups.entries()) {
    const value = response.value.slice(index * 4, index * 4 + 4);
    if (!value[0]?.owner.equals(program.programId) || !value[1]?.owner.equals(TOKEN_PROGRAM_ID))
      throw new Error('회차나 금고를 읽을 수 없습니다.');
    const decode = (type, info) => program.coder.accounts.decode(type, info.data);
    const account = decode('round',value[0]);
    const order = value[2] && decode('order',value[2]);
    const raw = b => BigInt(b.toString());
    const total = raw(account.total), tiers = account.tiers.map(t=>({ minimum: raw(t.minimum), price: raw(t.price) }));
    const tier = tiers.filter(t=>t.minimum<=total).at(-1), initial = tiers[0].price;
    const unit = tier?.price ?? initial;
    const funded = Boolean(tier), settled = 'settled' in account.state;
    const deadline = account.deadline.toNumber();
    const qty = order ? raw(order.quantity) : 0n;
    const gross = tier ? total*unit : 0n, fees = gross*BigInt(account.feeBps)/10000n;
    const diff = funded ? total*(initial-unit) : 0n, returned = raw(account.returned);
    out[which] = { address: round.round.toBase58(), vault: round.vault.toBase58(), total: Number(total), cap: account.cap.toNumber(),
      deadline, now, closed: now>=deadline, funded, settled, feeBps: account.feeBps,
      tiers: tiers.map(t=>({ minimum: Number(t.minimum), price: formatUnits(t.price) })), price: formatUnits(unit),
      vaultBalance: formatUnits(AccountLayout.decode(value[1].data).amount), deposited: formatUnits(total*initial),
      seller: formatUnits(gross-fees), fee: formatUnits(fees), difference: formatUnits(diff),
      claimed: formatUnits(settled ? returned : 0n), pending: formatUnits(settled ? diff-returned : diff),
      refunds: formatUnits(funded ? 0n : returned), buyer: buyer.toBase58(),
      quantity: Number(qty), escrow: formatUnits(qty*initial), back: formatUnits(qty*(funded ? initial-unit : initial)),
      paid: Boolean(order?.paid), bulkPaid: Boolean(value[3] && decode('order',value[3]).paid)
    };
  }
  return { cluster, slot:response.context.slot, observedAt:new Date().toISOString(),
    mint:s.mint, programId:s.programId, seller:s.people.seller, rounds:out, tag:s.tag,
    buyers:Object.fromEntries(['first','bulk','refund'].map(k => [k,s.people[k]])),
    transactions:s.transactions.map(t => ({ label:t.label, signature:t.signature,
      href:cluster === 'local' ? '/tx/'+t.signature : 'https://explorer.solana.com/tx/'+t.signature+'?cluster=devnet' })) };
}
