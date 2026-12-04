import { TAP_COIN_RATE, claimableTap, type TokenState } from '@tap/shared';
import type { UserDoc } from '../user/user.model.js';
import { getWallet } from '../wallet/wallet.service.js';
import { TokenClaim } from './token.model.js';

/** Friendly TON address (EQ.../UQ..., 48 chars base64url) or raw workchain:hash form. */
export function isTonAddress(a: string): boolean {
  return /^[EUkO0]Q[A-Za-z0-9_-]{46}$/.test(a) || /^-?\d+:[0-9a-fA-F]{64}$/.test(a);
}

export async function buildTokenState(user: UserDoc): Promise<TokenState> {
  const { totalEarned } = await getWallet(user.telegramId);
  return {
    rate: TAP_COIN_RATE,
    totalEarned,
    claimed: user.tapClaimed ?? 0,
    claimable: claimableTap(totalEarned, user.tapClaimed ?? 0),
    walletAddress: user.walletAddress ?? null,
  };
}

export type WalletResult = { ok: true } | { ok: false; error: string };

export async function connectWallet(user: UserDoc, address: string): Promise<WalletResult> {
  const addr = address.trim();
  if (!isTonAddress(addr)) return { ok: false, error: 'That does not look like a TON address' };
  user.walletAddress = addr;
  await user.save();
  return { ok: true };
}

/** Placeholder tx hash — swapped for a real TON transaction at token-generation. */
function scaffoldTxHash(seed: string): string {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return `0x${h.toString(16).padStart(8, '0')}${Date.now().toString(16)}`;
}

export type ClaimResult =
  | { ok: true; amount: number; txHash: string; state: TokenState }
  | { ok: false; error: string };

export async function claimTokens(user: UserDoc): Promise<ClaimResult> {
  if (!user.walletAddress) return { ok: false, error: 'Connect a wallet first' };
  const { totalEarned } = await getWallet(user.telegramId);
  const amount = claimableTap(totalEarned, user.tapClaimed ?? 0);
  if (amount <= 0) return { ok: false, error: 'Nothing to claim yet — keep earning!' };

  user.tapClaimed = (user.tapClaimed ?? 0) + amount;
  await user.save();

  const txHash = scaffoldTxHash(`${user.telegramId}:${user.tapClaimed}`);
  await TokenClaim.create({
    telegramId: user.telegramId,
    amount,
    walletAddress: user.walletAddress,
    txHash,
  });

  return { ok: true, amount, txHash, state: await buildTokenState(user) };
}
