use anchor_lang::prelude::*;
use anchor_spl::token::{self, Mint, Token, TokenAccount, TransferChecked};

declare_id!("EqJRw5mguNpCxjFeMr82nWVXfTUkKmR9Usu7UgHzAsPc");

#[constant]
pub const ROUND_SPACE: u32 = (8 + Round::INIT_SPACE) as u32;
#[constant]
pub const ORDER_SPACE: u32 = (8 + Order::INIT_SPACE) as u32;
/// Every new round pays 1% of its settled gross to the protocol treasury.
#[constant]
pub const FEE_BPS: u16 = 100;
#[constant]
pub const TREASURY: Pubkey = pubkey!("9wu8kFJpW3PBbpKAikdsRnhf7fisW28AosDfDmReDbTM");
/// Mints accepted despite a freeze authority: Circle USDC on devnet and on mainnet.
pub const FREEZABLE_MINTS: [Pubkey; 2] = [
    pubkey!("4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU"),
    pubkey!("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"),
];

#[program]
pub mod group_order {
    use super::*;

    pub fn open_round(
        ctx: Context<OpenRound>,
        id: u64,
        deadline: i64,
        tiers: Vec<Tier>,
        cap: u64,
        fee_bps: u16,
        fee_owner: Pubkey,
    ) -> Result<()> {
        token::initialize_account3(CpiContext::new(
            ctx.accounts.token_program.to_account_info(),
            token::InitializeAccount3 {
                account: ctx.accounts.vault.to_account_info(),
                mint: ctx.accounts.mint.to_account_info(),
                authority: ctx.accounts.round.to_account_info(),
            },
        ))?;
        require!(deadline > Clock::get()?.unix_timestamp, OrderError::Closed);
        require!(
            !tiers.is_empty() && tiers.len() <= 8,
            OrderError::InvalidTiers
        );
        require!(
            tiers
                .iter()
                .all(|t| t.minimum > 0 && t.minimum <= cap && t.price > 0),
            OrderError::InvalidTiers
        );
        require!(
            tiers
                .windows(2)
                .all(|t| t[0].minimum < t[1].minimum && t[0].price > t[1].price),
            OrderError::InvalidTiers
        );
        product(cap, tiers[0].price)?;
        // The arguments stay for wire compatibility; only the program's own terms pass.
        require!(fee_bps == FEE_BPS, OrderError::FeeRate);
        require!(fee_owner == TREASURY, OrderError::FeeRecipient);
        require!(
            ctx.accounts.mint.freeze_authority.is_none()
                || FREEZABLE_MINTS.contains(&ctx.accounts.mint.key()),
            OrderError::FreezableMint
        );
        ctx.accounts.round.set_inner(Round {
            seller: ctx.accounts.seller.key(),
            mint: ctx.accounts.mint.key(),
            vault: ctx.accounts.vault.key(),
            deadline,
            tiers,
            cap,
            fee_bps,
            fee_owner,
            total: 0,
            state: State::Open,
            id,
            bump: ctx.bumps.round,
            final_price: 0,
            returned: 0,
        });
        Ok(())
    }

    pub fn deposit(ctx: Context<Deposit>, quantity: u64) -> Result<()> {
        let round = &mut ctx.accounts.round;
        require!(
            Clock::get()?.unix_timestamp < round.deadline,
            OrderError::Closed
        );
        let new_total = round
            .total
            .checked_add(quantity)
            .ok_or(OrderError::Overflow)?;
        require!(quantity > 0 && new_total <= round.cap, OrderError::Capacity);
        let amount = product(quantity, round.tiers[0].price)?;
        token::transfer_checked(
            CpiContext::new(
                ctx.accounts.token_program.to_account_info(),
                TransferChecked {
                    from: ctx.accounts.source.to_account_info(),
                    to: ctx.accounts.vault.to_account_info(),
                    mint: ctx.accounts.mint.to_account_info(),
                    authority: ctx.accounts.buyer.to_account_info(),
                },
            ),
            amount,
            ctx.accounts.mint.decimals,
        )?;
        let order = &mut ctx.accounts.order;
        order.round = round.key();
        order.buyer = ctx.accounts.buyer.key();
        order.quantity = order
            .quantity
            .checked_add(quantity)
            .ok_or(OrderError::Overflow)?;
        round.total = new_total;
        Ok(())
    }

    pub fn settle(ctx: Context<Settle>) -> Result<()> {
        let round = &ctx.accounts.round;
        round.after_close()?;
        require!(round.state == State::Open, OrderError::WrongState);
        let price = round
            .tiers
            .iter()
            .rev()
            .find(|t| t.minimum <= round.total)
            .ok_or(OrderError::BelowMinimum)?
            .price;
        let gross = product(round.total, price)?;
        let fee = settlement_fee(gross, round.fee_bps);
        for (to, amount) in [
            (&ctx.accounts.seller_token, gross - fee),
            (&ctx.accounts.fee_token, fee),
        ] {
            pay(
                round,
                &ctx.accounts.vault,
                &ctx.accounts.mint,
                to,
                &ctx.accounts.token_program,
                amount,
            )?;
        }
        let round = &mut ctx.accounts.round;
        round.final_price = price;
        round.state = State::Settled;
        Ok(())
    }

    pub fn refund(ctx: Context<BuyerPayout>) -> Result<()> {
        let round = &ctx.accounts.round;
        round.after_close()?;
        require!(round.total < round.tiers[0].minimum, OrderError::Funded);
        let price = round.tiers[0].price;
        ctx.accounts.payout(price)?;
        ctx.accounts.round.state = State::Failed;
        Ok(())
    }

    pub fn claim_difference(ctx: Context<BuyerPayout>) -> Result<()> {
        let round = &ctx.accounts.round;
        require!(round.state == State::Settled, OrderError::WrongState);
        ctx.accounts
            .payout(round.tiers[0].price - round.final_price)
    }
}

fn product(a: u64, b: u64) -> Result<u64> {
    a.checked_mul(b).ok_or_else(|| error!(OrderError::Overflow))
}

fn settlement_fee(gross: u64, fee_bps: u16) -> u64 {
    // The rate is at most 100%. Splitting gross keeps the result exact even at u64::MAX.
    let bps = u64::from(fee_bps);
    (gross / 10_000) * bps + (gross % 10_000) * bps / 10_000
}

#[cfg(test)]
mod tests {
    use super::settlement_fee;

    #[test]
    fn fee_matches_wide_arithmetic_at_rounding_and_overflow_boundaries() {
        for gross in [0, 1, 9_999, 10_000, 10_001, u64::MAX - 9_999, u64::MAX] {
            for bps in 0..=10_000 {
                let expected = u128::from(gross) * u128::from(bps) / 10_000;
                assert_eq!(u128::from(settlement_fee(gross, bps)), expected);
            }
        }
    }
}

fn pay<'info>(
    round: &Account<'info, Round>,
    vault: &Account<'info, TokenAccount>,
    mint: &Account<'info, Mint>,
    to: &Account<'info, TokenAccount>,
    program: &Program<'info, Token>,
    amount: u64,
) -> Result<()> {
    let id = round.id.to_le_bytes();
    let bump = [round.bump];
    let seeds: &[&[u8]] = &[b"round", round.seller.as_ref(), &id, &bump];
    token::transfer_checked(
        CpiContext::new_with_signer(
            program.to_account_info(),
            TransferChecked {
                mint: mint.to_account_info(),
                from: vault.to_account_info(),
                to: to.to_account_info(),
                authority: round.to_account_info(),
            },
            &[seeds],
        ),
        amount,
        mint.decimals,
    )
}

#[derive(Accounts)]
#[instruction(id: u64)]
pub struct OpenRound<'info> {
    #[account(mut)]
    pub seller: Signer<'info>,
    pub mint: Box<Account<'info, Mint>>,
    #[account(init, payer = seller, space = ROUND_SPACE as usize, seeds = [b"round", seller.key().as_ref(), &id.to_le_bytes()], bump)]
    pub round: Box<Account<'info, Round>>,
    /// CHECK: Anchor creates this PDA with the classic SPL owner and length. InitializeAccount3
    /// atomically initializes it with the validated mint and the round as its sole authority.
    #[account(init, payer = seller, seeds = [b"vault", round.key().as_ref()], bump,
        owner = token_program.key(), space = TokenAccount::LEN)]
    pub vault: UncheckedAccount<'info>,
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct Deposit<'info> {
    #[account(mut)]
    pub buyer: Signer<'info>,
    #[account(mut, has_one = vault, has_one = mint)]
    pub round: Box<Account<'info, Round>>,
    pub mint: Box<Account<'info, Mint>>,
    #[account(mut)]
    pub vault: Box<Account<'info, TokenAccount>>,
    #[account(mut, token::authority = buyer, token::mint = mint)]
    pub source: Box<Account<'info, TokenAccount>>,
    #[account(init_if_needed, payer = buyer, space = ORDER_SPACE as usize, seeds = [b"order", round.key().as_ref(), buyer.key().as_ref()], bump)]
    pub order: Box<Account<'info, Order>>,
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct Settle<'info> {
    #[account(mut, has_one = vault, has_one = mint)]
    pub round: Box<Account<'info, Round>>,
    pub mint: Box<Account<'info, Mint>>,
    #[account(mut)]
    pub vault: Box<Account<'info, TokenAccount>>,
    #[account(mut, token::authority = round.seller, token::mint = mint)]
    pub seller_token: Box<Account<'info, TokenAccount>>,
    #[account(mut, token::authority = round.fee_owner, token::mint = mint)]
    pub fee_token: Box<Account<'info, TokenAccount>>,
    pub token_program: Program<'info, Token>,
}

#[derive(Accounts)]
pub struct BuyerPayout<'info> {
    pub buyer: Signer<'info>,
    #[account(mut, has_one = vault, has_one = mint)]
    pub round: Box<Account<'info, Round>>,
    pub mint: Box<Account<'info, Mint>>,
    #[account(mut)]
    pub vault: Box<Account<'info, TokenAccount>>,
    #[account(mut, has_one = round, has_one = buyer, seeds = [b"order", round.key().as_ref(), buyer.key().as_ref()], bump)]
    pub order: Box<Account<'info, Order>>,
    #[account(mut, token::authority = buyer, token::mint = mint)]
    pub destination: Box<Account<'info, TokenAccount>>,
    pub token_program: Program<'info, Token>,
}

impl BuyerPayout<'_> {
    fn payout(&mut self, unit: u64) -> Result<()> {
        require!(!self.order.paid, OrderError::AlreadyPaid);
        let amount = product(self.order.quantity, unit)?;
        pay(
            &self.round,
            &self.vault,
            &self.mint,
            &self.destination,
            &self.token_program,
            amount,
        )?;
        self.order.paid = true;
        self.round.returned = self
            .round
            .returned
            .checked_add(amount)
            .ok_or(OrderError::Overflow)?;
        Ok(())
    }
}

#[account]
#[derive(InitSpace)]
pub struct Round {
    pub seller: Pubkey,
    pub mint: Pubkey,
    pub vault: Pubkey,
    pub deadline: i64,
    #[max_len(8)]
    pub tiers: Vec<Tier>,
    pub cap: u64,
    pub fee_bps: u16,
    pub fee_owner: Pubkey,
    pub total: u64,
    pub state: State,
    pub id: u64,
    pub bump: u8,
    pub final_price: u64,
    pub returned: u64,
}
impl Round {
    fn after_close(&self) -> Result<()> {
        require!(
            Clock::get()?.unix_timestamp >= self.deadline,
            OrderError::TooEarly
        );
        Ok(())
    }
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, InitSpace)]
pub struct Tier {
    pub minimum: u64,
    pub price: u64,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, InitSpace, PartialEq, Eq)]
pub enum State {
    Open,
    Settled,
    Failed,
}

#[account]
#[derive(InitSpace)]
pub struct Order {
    pub round: Pubkey,
    pub buyer: Pubkey,
    pub quantity: u64,
    pub paid: bool,
}

#[error_code]
pub enum OrderError {
    #[msg("Round is closed")]
    Closed,
    #[msg("Invalid price tiers")]
    InvalidTiers,
    #[msg("Invalid round terms")]
    InvalidTerms,
    #[msg("Quantity exceeds capacity or is zero")]
    Capacity,
    #[msg("Amount overflow")]
    Overflow,
    #[msg("Deadline has not arrived")]
    TooEarly,
    #[msg("Cannot pay in this state")]
    WrongState,
    #[msg("Minimum quantity not reached")]
    BelowMinimum,
    #[msg("Funded rounds cannot be refunded")]
    Funded,
    #[msg("Order already paid")]
    AlreadyPaid,
    #[msg("Fee rate must be the program's 1%")]
    FeeRate,
    #[msg("Fee must go to the program treasury")]
    FeeRecipient,
    #[msg("Mint has a freeze authority and is not allowlisted")]
    FreezableMint,
}
