import { z } from 'zod';

export const taskTypeSchema = z.enum(['link', 'invite', 'balance']);
export type TaskType = z.infer<typeof taskTypeSchema>;

export const taskSchema = z.object({
  id: z.string(),
  title: z.string(),
  type: taskTypeSchema,
  target: z.string(), // url (link) or a numeric threshold as string (invite/balance)
  reward: z.number().nonnegative(),
  icon: z.string().optional(),
  isActive: z.boolean(),
  sponsor: z.string().optional(), // advertiser name (sponsored tasks)
  status: z.enum(['pending', 'done', 'claimed']).optional(), // per-user, when known
});
export type Task = z.infer<typeof taskSchema>;
