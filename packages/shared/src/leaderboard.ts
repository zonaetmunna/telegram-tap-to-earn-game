import { z } from 'zod';

export const leaderboardScopeSchema = z.enum(['global', 'weekly']);
export type LeaderboardScope = z.infer<typeof leaderboardScopeSchema>;

export const leaderboardEntrySchema = z.object({
  rank: z.number().int().positive(),
  telegramId: z.number(),
  name: z.string(),
  totalEarned: z.number(),
});
export type LeaderboardEntry = z.infer<typeof leaderboardEntrySchema>;

export const leaderboardSchema = z.object({
  scope: leaderboardScopeSchema,
  top: z.array(leaderboardEntrySchema),
  me: leaderboardEntrySchema.nullable(),
  total: z.number().int().nonnegative(),
});
export type Leaderboard = z.infer<typeof leaderboardSchema>;
