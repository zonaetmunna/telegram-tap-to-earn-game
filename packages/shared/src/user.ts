import { z } from 'zod';

export const userLevelsSchema = z.object({
  multitap: z.number().int().nonnegative(),
  energyLimit: z.number().int().nonnegative(),
  recharge: z.number().int().nonnegative(),
  autoFarm: z.number().int().nonnegative(),
});
export type UserLevels = z.infer<typeof userLevelsSchema>;

/** The player fields safe to send to the client. */
export const userPublicSchema = z.object({
  telegramId: z.number(),
  username: z.string().optional(),
  firstName: z.string().optional(),
  lastName: z.string().optional(),
  photoUrl: z.string().optional(),
  balance: z.number(),
  totalEarned: z.number(),
  claimable: z.number(), // reserved for the B3 on-chain claim
  energy: z.number(),
  levels: userLevelsSchema,
  referralCount: z.number().int().nonnegative(),
  dailyStreak: z.number().int().nonnegative(),
  notificationsEnabled: z.boolean(),
});
export type UserPublic = z.infer<typeof userPublicSchema>;
