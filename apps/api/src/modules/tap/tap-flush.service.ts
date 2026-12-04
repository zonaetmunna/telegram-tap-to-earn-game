import { randomUUID } from 'node:crypto';
import { credit } from '@tap/ledger';
import { env } from '../../config/env.js';
import { ledger, userAccount } from '../../infra/ledger.js';
import { redis } from '../../infra/redis.js';
import { GLOBAL_KEY, WEEKLY_TTL_SEC, weeklyKey } from '../leaderboard/leaderboard.service.js';
import { User } from '../user/user.model.js';
import { DIRTY_KEY, stateKey } from './tap.service.js';
import './tap.scripts.js';

const USERS_PER_RUN = 500;

/** Move one player's pending tap coins from Redis into the ledger. Returns the amount moved. */
export async function flushUser(telegramId: number): Promise<number> {
  const member = String(telegramId);
  const claim = await redis.claimPending(stateKey(telegramId), DIRTY_KEY, randomUUID(), member);
  if (!claim) return 0;

  const [flushId, amount] = claim;
  await credit(ledger, {
    to: userAccount(telegramId),
    amount: Number(amount),
    reason: 'taps',
    idempotencyKey: `taps:${telegramId}:${flushId}`,
  });
  await redis.finishFlush(
    stateKey(telegramId),
    GLOBAL_KEY,
    weeklyKey(),
    DIRTY_KEY,
    flushId,
    member,
    WEEKLY_TTL_SEC,
  );
  return Number(amount);
}

export async function flushAll(): Promise<void> {
  const members = await redis.srandmember(DIRTY_KEY, USERS_PER_RUN);
  const flushed: number[] = [];
  for (const member of members) {
    const telegramId = Number(member);
    try {
      if ((await flushUser(telegramId)) > 0) flushed.push(telegramId);
    } catch (err) {
      console.error(`tap flush failed for ${telegramId}:`, err);
    }
  }
  if (flushed.length > 0) {
    // A tapping player is active and should get the next "energy full" DM again.
    await User.updateMany(
      { telegramId: { $in: flushed } },
      { lastSeenAt: new Date(), notifiedEnergyAt: null },
    );
  }
}

/** Flush on an interval. The returned function stops the timer and runs one last flush. */
export function startTapFlusher(): () => Promise<void> {
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      await flushAll();
    } catch (err) {
      console.error('tap flush error:', err);
    } finally {
      running = false;
    }
  };
  const timer = setInterval(() => void tick(), env.TAP_FLUSH_MS);
  return async () => {
    clearInterval(timer);
    await flushAll();
  };
}
