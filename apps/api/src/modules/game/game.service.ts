import {
  SPIN_PRIZES,
  computeOfflineEarnings,
  dailyPreview,
  dayNumber,
  effectiveStats,
  type GameState,
  type TapRequest,
  type TapResponse,
  type UpgradeKey,
} from '@tap/shared';
import type { UserDoc } from '../user/user.model.js';
import { getConfig } from '../game-config/game-config.service.js';
import { recordTapBatch, refillEnergy } from '../tap/tap.service.js';
import { earn, spend } from '../wallet/wallet.service.js';
import { buildGameState, getLevels } from '../user/user.service.js';

/** Server-authoritative tap batch. Redis checks the rate limit and energy and holds
 *  the coins until the flusher writes them to the ledger. The client's `taps` is
 *  only an upper bound; taps beyond what the bucket and energy allow are dropped. */
export async function applyTapBatch(user: UserDoc, batch: TapRequest): Promise<TapResponse> {
  const config = await getConfig();
  const stats = effectiveStats(config, getLevels(user));
  return recordTapBatch(user.telegramId, batch.batchId, batch.taps, stats);
}

export type UpgradeResult = { ok: true; state: GameState } | { ok: false; error: string };

/** Buy the next level of an upgrade (server validates cost). */
export async function buyUpgrade(user: UserDoc, key: UpgradeKey): Promise<UpgradeResult> {
  const config = await getConfig();
  const levels = getLevels(user);
  const nextLevel = levels[key] + 1;
  const next = config.upgrades[key][nextLevel] ?? null;
  if (!next) return { ok: false, error: 'Already at max level' };

  // One charge per (player, upgrade, level): a retry after a failed save doesn't pay twice.
  const paid = await spend(
    user.telegramId,
    next.cost,
    `upgrade:${key}`,
    `upgrade:${user.telegramId}:${key}:${nextLevel}`,
  );
  if (!paid) return { ok: false, error: 'Not enough coins' };

  user.levels = { ...levels, [key]: nextLevel };
  if (key === 'autoFarm') user.autoFarmLastAt = new Date(); // start farming now
  await user.save();

  return { ok: true, state: await buildGameState(user) };
}

/** Credit auto-farm coins accrued while away (capped), reset the clock, save.
 *  Returns the amount earned so the client can show an "earned while away" modal. */
export async function collectOffline(user: UserDoc): Promise<number> {
  const config = await getConfig();
  const stats = effectiveStats(config, getLevels(user));
  const now = Date.now();
  const since = user.autoFarmLastAt.getTime();

  const earned = computeOfflineEarnings(stats.autoFarmPerSec, since, now, config.autoFarmCapHours);
  await earn(user.telegramId, earned, 'offline', `offline:${user.telegramId}:${since}`);
  user.autoFarmLastAt = new Date(now);
  await user.save();
  return earned;
}

export type SpinResult =
  { ok: true; index: number; state: GameState } | { ok: false; error: string };

/** Daily free spin — weighted random prize, once per day (server-authoritative). */
export async function spin(user: UserDoc): Promise<SpinResult> {
  const now = Date.now();
  const today = dayNumber(now);
  if ((user.lastSpinKey ?? 0) === today) {
    return { ok: false, error: 'Come back tomorrow for your free spin' };
  }

  const total = SPIN_PRIZES.reduce((s, p) => s + p.weight, 0);
  let r = Math.random() * total;
  let index = 0;
  for (let i = 0; i < SPIN_PRIZES.length; i++) {
    r -= SPIN_PRIZES[i].weight;
    if (r <= 0) {
      index = i;
      break;
    }
  }

  const prize = SPIN_PRIZES[index];
  if (prize.kind === 'energy') {
    const config = await getConfig();
    await refillEnergy(user.telegramId, effectiveStats(config, getLevels(user)).maxEnergy);
  } else {
    await earn(user.telegramId, prize.amount, 'spin', `spin:${user.telegramId}:${today}`);
  }
  user.lastSpinKey = today;
  await user.save();
  return { ok: true, index, state: await buildGameState(user) };
}

export type DailyClaim =
  { ok: true; reward: number; day: number; state: GameState } | { ok: false; error: string };

export async function claimDaily(user: UserDoc): Promise<DailyClaim> {
  const config = await getConfig();
  const now = Date.now();
  const preview = dailyPreview(
    user.dailyStreak,
    user.lastDailyAt ? user.lastDailyAt.getTime() : null,
    now,
    config.dailyRewards,
  );
  if (!preview.canClaim) return { ok: false, error: 'Already claimed today' };

  await earn(
    user.telegramId,
    preview.nextReward,
    'daily',
    `daily:${user.telegramId}:${dayNumber(now)}`,
  );
  user.dailyStreak = preview.streak;
  user.lastDailyAt = new Date(now);
  await user.save();

  return {
    ok: true,
    reward: preview.nextReward,
    day: preview.streak,
    state: await buildGameState(user),
  };
}
