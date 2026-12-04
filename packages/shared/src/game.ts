import { z } from 'zod';
import { upgradeKeySchema } from './config.js';
import { userPublicSchema } from './user.js';

/** Per-upgrade snapshot for the boosts screen. */
export const upgradeStateSchema = z.object({
  key: upgradeKeySchema,
  level: z.number().int(),
  value: z.number(),
  nextCost: z.number().nullable(), // null when maxed
  nextValue: z.number().nullable(),
  maxed: z.boolean(),
});
export type UpgradeState = z.infer<typeof upgradeStateSchema>;

/** Full game state the client renders — user + effective (computed) stats. */
export const dailyStateSchema = z.object({
  canClaim: z.boolean(),
  streak: z.number().int(),
  nextReward: z.number(),
});
export type DailyState = z.infer<typeof dailyStateSchema>;

export const gameStateSchema = z.object({
  user: userPublicSchema,
  coinsPerTap: z.number(),
  maxEnergy: z.number(),
  regenPerSec: z.number(),
  upgrades: z.array(upgradeStateSchema),
  daily: dailyStateSchema,
  canSpin: z.boolean(), // daily free spin available today
  serverTime: z.number(), // epoch ms, so the client can predict energy locally
});
export type GameState = z.infer<typeof gameStateSchema>;

/** A batch of taps collected on the client. `batchId` lets the server ignore a retried batch. */
export const tapRequestSchema = z.object({
  batchId: z.string().uuid(),
  taps: z.number().int().positive().max(10_000),
});
export type TapRequest = z.infer<typeof tapRequestSchema>;

export const tapResponseSchema = z.object({
  applied: z.number().int().nonnegative(), // how many taps the server actually counted
  energy: z.number(),
});
export type TapResponse = z.infer<typeof tapResponseSchema>;

export const upgradeRequestSchema = z.object({
  key: upgradeKeySchema,
});
export type UpgradeRequest = z.infer<typeof upgradeRequestSchema>;

export const dailyResultSchema = z.object({
  reward: z.number(),
  day: z.number().int(),
  state: gameStateSchema,
});
export type DailyResult = z.infer<typeof dailyResultSchema>;

/** Generic "claimed a reward, here's your new state" response (tasks, etc.). */
export const claimResultSchema = z.object({
  reward: z.number(),
  state: gameStateSchema,
});
export type ClaimResult = z.infer<typeof claimResultSchema>;
