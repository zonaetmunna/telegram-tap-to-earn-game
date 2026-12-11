import type { Leaderboard, LeaderboardEntry, LeaderboardScope } from '@tap/shared';
import { redis } from '../../infra/redis.js';
import { User, type UserDoc } from '../user/user.model.js';

export const GLOBAL_KEY = 'lb:global';
const WEEK_MS = 7 * 86_400_000;
// Keep last week's board around a little longer than the week itself.
export const WEEKLY_TTL_SEC = 14 * 86_400;

export function weeklyKey(): string {
  return `lb:weekly:${Math.floor(Date.now() / WEEK_MS)}`;
}

function keyFor(scope: LeaderboardScope): string {
  return scope === 'weekly' ? weeklyKey() : GLOBAL_KEY;
}

/** Add freshly earned coins to the global and weekly boards. */
export async function bumpLeaderboard(telegramId: number, amount: number): Promise<void> {
  const member = String(telegramId);
  const weekly = weeklyKey();
  await redis
    .multi()
    .zincrby(GLOBAL_KEY, amount, member)
    .zincrby(weekly, amount, member)
    .expire(weekly, WEEKLY_TTL_SEC)
    .exec();
}

function nameOf(
  u: { firstName?: string | null; username?: string | null },
  fallback: string,
): string {
  return u.firstName ?? u.username ?? fallback;
}

export async function topPlayers(
  scope: LeaderboardScope,
  limit = 100,
): Promise<LeaderboardEntry[]> {
  const raw = await redis.zrevrange(keyFor(scope), 0, limit - 1, 'WITHSCORES');
  const rows: { telegramId: number; score: number }[] = [];
  for (let i = 0; i < raw.length; i += 2) {
    rows.push({ telegramId: Number(raw[i]), score: Number(raw[i + 1]) });
  }

  const users = await User.find({ telegramId: { $in: rows.map((r) => r.telegramId) } })
    .select('telegramId username firstName')
    .lean();
  const nameById = new Map(users.map((u) => [u.telegramId, nameOf(u, 'Player')]));

  return rows.map((r, i) => ({
    rank: i + 1,
    telegramId: r.telegramId,
    name: nameById.get(r.telegramId) ?? 'Player',
    totalEarned: r.score,
  }));
}

export async function getLeaderboard(user: UserDoc, scope: LeaderboardScope): Promise<Leaderboard> {
  const key = keyFor(scope);
  const member = String(user.telegramId);
  const [top, rank, score, total] = await Promise.all([
    topPlayers(scope),
    redis.zrevrank(key, member),
    redis.zscore(key, member),
    redis.zcard(key),
  ]);

  return {
    scope,
    top,
    // Players who haven't earned anything this period aren't on the board yet.
    me:
      rank === null
        ? null
        : {
            rank: rank + 1,
            telegramId: user.telegramId,
            name: nameOf(user, 'You'),
            totalEarned: Number(score ?? 0),
          },
    total,
  };
}
