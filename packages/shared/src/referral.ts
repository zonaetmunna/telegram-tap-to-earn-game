import { z } from 'zod';

export const referralFriendSchema = z.object({
  telegramId: z.number(),
  name: z.string(),
  totalEarned: z.number(),
});
export type ReferralFriend = z.infer<typeof referralFriendSchema>;

export const referralInfoSchema = z.object({
  count: z.number().int(),
  inviteLink: z.string(),
  friends: z.array(referralFriendSchema),
});
export type ReferralInfo = z.infer<typeof referralInfoSchema>;
