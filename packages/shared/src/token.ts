import { z } from 'zod';

/** Coins that must be earned to unlock 1 claimable $TAP. */
export const TAP_COIN_RATE = 100_000;

export function claimableTap(totalEarned: number, tapClaimed: number): number {
  return Math.max(0, Math.floor(totalEarned / TAP_COIN_RATE) - tapClaimed);
}

export const tokenStateSchema = z.object({
  rate: z.number(), // coins per $TAP
  totalEarned: z.number(),
  claimed: z.number(), // $TAP already sent on-chain
  claimable: z.number(), // $TAP available to claim now
  walletAddress: z.string().nullable(),
});
export type TokenState = z.infer<typeof tokenStateSchema>;
