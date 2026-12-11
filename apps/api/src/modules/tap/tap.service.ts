import { computeEnergyNow, type EffectiveStats } from '@tap/shared';
import { env } from '../../config/env.js';
import { redis } from '../../infra/redis.js';
import './tap.scripts.js';

// Players with coins waiting to be written to the ledger.
export const DIRTY_KEY = 'tap:dirty';

export function stateKey(telegramId: number): string {
  return `tap:${telegramId}`;
}

export interface TapBatchResult {
  applied: number;
  energy: number;
}

export async function recordTapBatch(
  telegramId: number,
  batchId: string,
  taps: number,
  stats: EffectiveStats,
): Promise<TapBatchResult> {
  const [applied, energy] = await redis.tapBatch(
    stateKey(telegramId),
    `tap:batch:${telegramId}:${batchId}`,
    DIRTY_KEY,
    Date.now(),
    taps,
    env.TAP_MAX_PER_SEC,
    env.TAP_BURST_SEC,
    stats.maxEnergy,
    stats.regenPerSec,
    stats.coinsPerTap,
    String(telegramId),
  );
  return { applied, energy };
}

/** Current energy; a player who has never tapped starts full. */
export async function readEnergy(telegramId: number, stats: EffectiveStats): Promise<number> {
  const [energy, energyAt] = await redis.hmget(stateKey(telegramId), 'energy', 'energy_at');
  if (energy === null || energyAt === null) return stats.maxEnergy;
  return computeEnergyNow(
    Number(energy),
    Number(energyAt),
    stats.maxEnergy,
    stats.regenPerSec,
    Date.now(),
  );
}

export async function refillEnergy(telegramId: number, maxEnergy: number): Promise<void> {
  await redis.hset(stateKey(telegramId), { energy: maxEnergy, energy_at: Date.now() });
}

/** Coins tapped but not yet written to the ledger. */
export async function unflushedCoins(telegramId: number): Promise<number> {
  const [pending, inflight] = await redis.hmget(stateKey(telegramId), 'pending', 'flush_amount');
  return Number(pending ?? 0) + Number(inflight ?? 0);
}
