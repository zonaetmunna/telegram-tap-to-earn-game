import { z } from 'zod';

export const clanMemberSchema = z.object({
  telegramId: z.number(),
  name: z.string(),
  totalEarned: z.number(),
});
export type ClanMember = z.infer<typeof clanMemberSchema>;

export const clanSummarySchema = z.object({
  id: z.string(),
  name: z.string(),
  emoji: z.string(),
  memberCount: z.number().int(),
  totalEarned: z.number(),
  rank: z.number().int(),
});
export type ClanSummary = z.infer<typeof clanSummarySchema>;

export const clanDetailSchema = clanSummarySchema.extend({
  members: z.array(clanMemberSchema),
  isOwner: z.boolean(),
});
export type ClanDetail = z.infer<typeof clanDetailSchema>;

export const CLAN_CREATE_COST = 50_000;
