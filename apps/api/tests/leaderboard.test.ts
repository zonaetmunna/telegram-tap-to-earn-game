import { describe, expect, it } from 'vitest';
import { getLeaderboard } from '../src/modules/leaderboard/leaderboard.service.js';
import { User } from '../src/modules/user/user.model.js';
import { earn } from '../src/modules/wallet/wallet.service.js';

async function player(telegramId: number, firstName: string, earned: number[]) {
  const user = await User.create({ telegramId, firstName });
  for (const [i, amount] of earned.entries()) {
    await earn(telegramId, amount, 'task', `task:${telegramId}:${i}`);
  }
  return user;
}

describe('leaderboard', () => {
  it('orders players by coins earned, highest first', async () => {
    await player(1, 'Low', [100]);
    const mid = await player(2, 'Mid', [200, 300]);
    await player(3, 'Top', [1000]);

    const board = await getLeaderboard(mid, 'global');
    expect(board.top.map((e) => [e.rank, e.name, e.totalEarned])).toEqual([
      [1, 'Top', 1000],
      [2, 'Mid', 500],
      [3, 'Low', 100],
    ]);
    expect(board.me).toMatchObject({ rank: 2, totalEarned: 500 });
    expect(board.total).toBe(3);
  });

  it('keeps the weekly board in step with the global one', async () => {
    const a = await player(1, 'A', [50]);
    await player(2, 'B', [70]);
    const weekly = await getLeaderboard(a, 'weekly');
    expect(weekly.top.map((e) => e.telegramId)).toEqual([2, 1]);
    expect(weekly.me?.rank).toBe(2);
  });

  it('does not count a repeated reward twice', async () => {
    const user = await player(1, 'A', [80]);
    await earn(1, 80, 'task', 'task:1:0');
    const board = await getLeaderboard(user, 'global');
    expect(board.me?.totalEarned).toBe(80);
  });

  it('leaves out players who have not earned yet', async () => {
    const idle = await User.create({ telegramId: 9, firstName: 'Idle' });
    await player(1, 'A', [10]);
    const board = await getLeaderboard(idle, 'global');
    expect(board.me).toBeNull();
    expect(board.top).toHaveLength(1);
  });
});
