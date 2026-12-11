import type { ClaimResult, Task } from '@tap/shared';
import type { UserDoc } from '../user/user.model.js';
import { TaskModel } from './task.model.js';
import { buildGameState } from '../user/user.service.js';
import { earn, getWallet } from '../wallet/wallet.service.js';

interface TaskLean {
  _id: unknown;
  title: string;
  type: 'link' | 'invite' | 'balance';
  target: string;
  reward: number;
  icon?: string;
  isActive: boolean;
  sponsor?: string;
  budget?: number;
  costPerComplete?: number;
  spent?: number;
}

/** Whether a task's requirement is satisfied (link tasks are honor-based). */
function isDone(t: TaskLean, user: UserDoc, totalEarned: number): boolean {
  if (t.type === 'link') return true;
  if (t.type === 'invite') return user.referralCount >= Number(t.target || 0);
  if (t.type === 'balance') return totalEarned >= Number(t.target || 0);
  return false;
}

export async function listTasks(user: UserDoc): Promise<Task[]> {
  const tasks = (await TaskModel.find({ isActive: true })
    .sort({ sortOrder: 1 })
    .lean()) as unknown as TaskLean[];
  const claimed = new Set((user.claimedTasks ?? []).map(String));
  const { totalEarned } = await getWallet(user.telegramId);

  return tasks.map((t) => ({
    id: String(t._id),
    title: t.title,
    type: t.type,
    target: t.target,
    reward: t.reward,
    icon: t.icon,
    isActive: t.isActive,
    sponsor: t.sponsor || undefined,
    status: claimed.has(String(t._id))
      ? 'claimed'
      : isDone(t, user, totalEarned)
        ? 'done'
        : 'pending',
  }));
}

export type TaskClaim = ClaimResult | { error: string };

export async function claimTask(user: UserDoc, taskId: string): Promise<TaskClaim> {
  const t = (await TaskModel.findById(taskId).lean()) as unknown as
    (TaskLean & { _id: unknown }) | null;
  if (!t || !t.isActive) return { error: 'Task not found' };

  const claimed = (user.claimedTasks ?? []).map(String);
  if (claimed.includes(String(t._id))) return { error: 'Already claimed' };
  const { totalEarned } = await getWallet(user.telegramId);
  if (!isDone(t, user, totalEarned)) return { error: 'Task not completed yet' };

  await earn(user.telegramId, t.reward, 'task', `task:${user.telegramId}:${String(t._id)}`);
  user.claimedTasks = [...claimed, String(t._id)];
  await user.save();

  // Sponsored task → charge the advertiser's budget; auto-end the campaign when spent out.
  const cost = t.costPerComplete ?? 0;
  if (t.sponsor || cost > 0) {
    const newSpent = (t.spent ?? 0) + cost;
    const exhausted = (t.budget ?? 0) > 0 && newSpent >= (t.budget ?? 0);
    await TaskModel.findByIdAndUpdate(t._id, {
      $inc: { spent: cost, completions: 1 },
      ...(exhausted ? { isActive: false } : {}),
    });
  }

  return { reward: t.reward, state: await buildGameState(user) };
}
