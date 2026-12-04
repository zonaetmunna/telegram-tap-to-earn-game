import { z } from 'zod';

export const battlePassTierSchema = z.object({
  level: z.number().int(),
  free: z.number().nonnegative(), // free-track coin reward
  premium: z.number().nonnegative(), // premium-track coin reward
});
export type BattlePassTier = z.infer<typeof battlePassTierSchema>;

/** The season definition (admin-editable, stored server-side). */
export const battlePassSchema = z.object({
  seasonId: z.number().int(),
  title: z.string(),
  endsAt: z.number(), // epoch ms
  xpPerLevel: z.number().positive(), // coins earned to advance one level
  premiumPriceStars: z.number().int().positive(),
  tiers: z.array(battlePassTierSchema),
});
export type BattlePass = z.infer<typeof battlePassSchema>;

export const battlePassTierStateSchema = battlePassTierSchema.extend({
  unlocked: z.boolean(),
  freeClaimed: z.boolean(),
  premiumClaimed: z.boolean(),
});
export type BattlePassTierState = z.infer<typeof battlePassTierStateSchema>;

/** Client-facing progress for the current player. */
export const battlePassStateSchema = z.object({
  seasonId: z.number().int(),
  title: z.string(),
  endsAt: z.number(),
  xp: z.number(),
  level: z.number().int(),
  xpPerLevel: z.number(),
  xpIntoLevel: z.number(), // progress toward the next level
  premium: z.boolean(),
  premiumPriceStars: z.number().int(),
  tiers: z.array(battlePassTierStateSchema),
});
export type BattlePassState = z.infer<typeof battlePassStateSchema>;

export const DEFAULT_BATTLE_PASS: BattlePass = {
  seasonId: 1,
  title: 'Season 1 · Genesis',
  endsAt: 1798675200000, // 2026-12-31
  xpPerLevel: 100_000,
  premiumPriceStars: 100,
  tiers: Array.from({ length: 20 }, (_, i) => {
    const level = i + 1;
    return { level, free: level * 5_000, premium: level * 15_000 };
  }),
};
