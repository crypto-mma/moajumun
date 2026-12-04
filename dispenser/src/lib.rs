use solana_account_info::AccountInfo;
use solana_cpi::{invoke, invoke_signed};
use solana_program_entrypoint::entrypoint;
use solana_program_error::{ProgramError as Error, ProgramResult};
use solana_program_pack::Pack;
use solana_pubkey::{pubkey, Pubkey};
use solana_system_interface::{instruction as system, program as system_program};
use solana_sysvar::{rent::Rent, Sysvar};
use spl_token::state::{Account, Mint};

entrypoint!(process_instruction);

const ASSOCIATED_TOKEN: Pubkey = pubkey!("ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL");
const ALREADY_RECEIVED: Error = Error::Custom(1);
const EMPTY: Error = Error::Custom(2);
const AMOUNT_CHANGED: Error = Error::Custom(3);

fn ata(owner: &Pubkey, mint: &Pubkey) -> Pubkey {
    Pubkey::find_program_address(
        &[owner.as_ref(), spl_token::id().as_ref(), mint.as_ref()],
        &ASSOCIATED_TOKEN,
    )
    .0
}

// A PDA may already hold lamports. Top up, allocate and assign in the same transaction.
fn initialize<'a>(
    id: &Pubkey,
    payer: &AccountInfo<'a>,
    pda: &AccountInfo<'a>,
    sys: &AccountInfo<'a>,
    size: usize,
    seeds: &[&[u8]],
) -> ProgramResult {
    if sys.key != &system_program::ID || pda.owner != &system_program::ID || !pda.data_is_empty() {
        return Err(Error::InvalidAccountData);
    }
    let needed = Rent::get()?
        .minimum_balance(size)
        .saturating_sub(pda.lamports());
    if needed > 0 {
        invoke(
            &system::transfer(payer.key, pda.key, needed),
            &[payer.clone(), pda.clone(), sys.clone()],
        )?;
    }
    invoke_signed(
        &system::allocate(pda.key, size as u64),
        &[pda.clone(), sys.clone()],
        &[seeds],
    )?;
    invoke_signed(
        &system::assign(pda.key, id),
        &[pda.clone(), sys.clone()],
        &[seeds],
    )
}

// The mint authority initializes (0) or updates (2) one grant amount; a wallet claims it (1).
pub fn process_instruction(id: &Pubkey, accounts: &[AccountInfo], data: &[u8]) -> ProgramResult {
    let (op, amount_bytes) = data.split_first().ok_or(Error::InvalidInstructionData)?;
    let amount = u64::from_le_bytes(
        amount_bytes
            .try_into()
            .map_err(|_| Error::InvalidInstructionData)?,
    );
    if amount == 0 {
        return Err(Error::InvalidInstructionData);
    }
    let [signer, mint, config, sys, tail @ ..] = accounts else {
        return Err(Error::NotEnoughAccountKeys);
    };
    if !signer.is_signer {
        return Err(Error::MissingRequiredSignature);
    }
    if mint.owner != &spl_token::id() || sys.key != &system_program::ID {
        return Err(Error::IncorrectProgramId);
    }
    let (expected, bump) = Pubkey::find_program_address(&[b"grant", mint.key.as_ref()], id);
    if config.key != &expected {
        return Err(Error::InvalidSeeds);
    }
    let signing: &[&[u8]] = &[b"grant", mint.key.as_ref(), &[bump]];
    let mint_data = Mint::unpack(&mint.try_borrow_data()?)?;
    match (*op, tail) {
        (0 | 2, []) => {
            if mint_data.mint_authority != Some(*signer.key).into() {
                return Err(Error::IllegalOwner);
            }
            if *op == 0 {
                if config.owner == id {
                    return Err(Error::AccountAlreadyInitialized);
                }
                initialize(id, signer, config, sys, 8, signing)?;
            } else if config.owner != id {
                return Err(Error::UninitializedAccount);
            }
            config.try_borrow_mut_data()?.copy_from_slice(amount_bytes);
            Ok(())
        }
        (1, [receipt, vault, dest, token]) => {
            if config.owner != id || *config.try_borrow_data()? != amount_bytes {
                return Err(AMOUNT_CHANGED);
            }
            if token.key != &spl_token::id() || vault.owner != token.key || dest.owner != token.key
            {
                return Err(Error::IncorrectProgramId);
            }
            let (expected, bump) = Pubkey::find_program_address(
                &[b"received", config.key.as_ref(), signer.key.as_ref()],
                id,
            );
            if receipt.key != &expected
                || *vault.key != ata(config.key, mint.key)
                || *dest.key != ata(signer.key, mint.key)
            {
                return Err(Error::InvalidSeeds);
            }
            if receipt.owner == id {
                return Err(ALREADY_RECEIVED);
            }
            let source = Account::unpack(&vault.try_borrow_data()?)?;
            let recipient = Account::unpack(&dest.try_borrow_data()?)?;
            if source.owner != *config.key
                || recipient.owner != *signer.key
                || recipient.mint != *mint.key
            {
                return Err(Error::InvalidAccountData);
            }
            if source.amount < amount {
                return Err(EMPTY);
            }
            initialize(
                id,
                signer,
                receipt,
                sys,
                1,
                &[
                    b"received",
                    config.key.as_ref(),
                    signer.key.as_ref(),
                    &[bump],
                ],
            )?;
            receipt.try_borrow_mut_data()?[0] = 1;
            let transfer = spl_token::instruction::transfer_checked(
                token.key,
                vault.key,
                mint.key,
                dest.key,
                config.key,
                &[],
                amount,
                mint_data.decimals,
            )?;
            invoke_signed(
                &transfer,
                &[
                    vault.clone(),
                    mint.clone(),
                    dest.clone(),
                    config.clone(),
                    token.clone(),
                ],
                &[signing],
            )
        }
        _ => Err(Error::InvalidInstructionData),
    }
}
