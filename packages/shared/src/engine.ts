import type { GameConfig, UpgradeLevel } from './config.js';
import type { UserLevels } from './user.js';

// The only implementation of the game math. The server uses it to decide, the
// client uses it to predict between syncs.

export interface EffectiveStats {
  coinsPerTap: number;
  maxEnergy: number;
  regenPerSec: number;
  autoFarmPerSec: number;
}

/** The upgrade `value` at a given level, clamped to the table's bounds. */
export function statAtLevel(arr: UpgradeLevel[], level: number, fallback: number): number {
  return arr[level]?.value ?? arr[arr.length - 1]?.value ?? fallback;
}

/** The next purchasable level, or null if already maxed. */
export function nextUpgrade(arr: UpgradeLevel[], level: number): UpgradeLevel | null {
  return arr[level + 1] ?? null;
}

/** Effective stats derived from config + the user's upgrade levels. */
export function effectiveStats(config: GameConfig, levels: UserLevels): EffectiveStats {
  return {
    coinsPerTap: statAtLevel(config.upgrades.multitap, levels.multitap, config.baseCoinsPerTap),
    maxEnergy: statAtLevel(config.upgrades.energyLimit, levels.energyLimit, config.baseMaxEnergy),
    regenPerSec: statAtLevel(config.upgrades.recharge, levels.recharge, config.baseRegenPerSec),
    autoFarmPerSec: statAtLevel(config.upgrades.autoFarm, levels.autoFarm, 0),
  };
}

/** Energy regenerated up to `nowMs`, clamped to maxEnergy. */
export function computeEnergyNow(
  energy: number,
  lastEnergyAtMs: number,
  maxEnergy: number,
  regenPerSec: number,
  nowMs: number,
): number {
  const elapsedSec = Math.max(0, (nowMs - lastEnergyAtMs) / 1000);
  return Math.min(maxEnergy, energy + elapsedSec * regenPerSec);
}

/** Auto-farm coins accrued since `lastAtMs`, capped at `capHours`. */
export function computeOfflineEarnings(
  autoFarmPerSec: number,
  lastAtMs: number,
  nowMs: number,
  capHours: number,
): number {
  if (autoFarmPerSec <= 0) return 0;
  const elapsedSec = Math.max(0, (nowMs - lastAtMs) / 1000);
  const capped = Math.min(elapsedSec, capHours * 3600);
  return Math.floor(capped * autoFarmPerSec);
}

const DAY_MS = 86_400_000;
export function dayNumber(ms: number): number {
  return Math.floor(ms / DAY_MS);
}

export interface DailyPreview {
  canClaim: boolean;
  streak: number; // streak that WOULD result from claiming now (or current if already claimed)
  nextReward: number;
}

/** Daily-reward streak logic (UTC-day based), shared by state preview + claim. */
export function dailyPreview(
  currentStreak: number,
  lastMs: number | null,
  nowMs: number,
  rewards: number[],
): DailyPreview {
  const today = dayNumber(nowMs);
  const last = lastMs === null ? null : dayNumber(lastMs);
  const canClaim = last === null || today > last;
  let streak: number;
  if (last === null) streak = 1;
  else if (today === last)
    streak = currentStreak; // already claimed today
  else if (today - last === 1)
    streak = currentStreak + 1; // consecutive day
  else streak = 1; // missed a day → reset
  const idx = Math.min(Math.max(streak - 1, 0), rewards.length - 1);
  return { canClaim, streak, nextReward: rewards[idx] ?? 0 };
}
