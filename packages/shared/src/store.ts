import { z } from 'zod';

export const adRewardTypeSchema = z.enum(['energy', 'coins']);
export type AdRewardType = z.infer<typeof adRewardTypeSchema>;

export const storeProductSchema = z.object({
  id: z.string(),
  title: z.string(),
  desc: z.string(),
  icon: z.string(),
  stars: z.number().int().positive(), // price in Telegram Stars
  kind: z.enum(['energy', 'coins', 'premium']),
  amount: z.number().nonnegative(), // coins granted (0 for energy = full refill)
});
export type StoreProduct = z.infer<typeof storeProductSchema>;
