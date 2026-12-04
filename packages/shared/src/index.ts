import { z } from 'zod';

/* ============================ Upgrades ============================ */

export const UPGRADE_KEYS = ['multitap', 'energyLimit', 'recharge', 'autoFarm'] as const;
export const upgradeKeySchema = z.enum(UPGRADE_KEYS);
export type UpgradeKey = z.infer<typeof upgradeKeySchema>;

/** One level of an upgrade. `value` meaning depends on the upgrade:
 *  multitap → coins/tap, energyLimit → max energy, recharge → regen/sec, autoFarm → coins/sec. */
export const upgradeLevelSchema = z.object({
  level: z.number().int().nonnegative(),
  cost: z.number().nonnegative(),
  value: z.number(),
});
export type UpgradeLevel = z.infer<typeof upgradeLevelSchema>;

/* ========================== Game config ========================== */

export const gameConfigSchema = z.object({
  baseCoinsPerTap: z.number().positive(),
  baseMaxEnergy: z.number().positive(),
  baseRegenPerSec: z.number().positive(),
  referralBonus: z.number().nonnegative(), // flat coins granted to both on join
  referralPercent: z.number().min(0).max(100), // % of referee earnings paid to referrer
  autoFarmCapHours: z.number().positive(),
  upgrades: z.object({
    multitap: z.array(upgradeLevelSchema),
    energyLimit: z.array(upgradeLevelSchema),
    recharge: z.array(upgradeLevelSchema),
    autoFarm: z.array(upgradeLevelSchema),
  }),
  dailyRewards: z.array(z.number().nonnegative()), // reward per streak day (index 0 = day 1)
  ads: z
    .object({
      energyPerDay: z.number().int().nonnegative(), // # of "full energy" ads/day
      coinReward: z.number().nonnegative(), // coins granted per bonus-coin ad
      coinPerDay: z.number().int().nonnegative(), // # of bonus-coin ads/day
      cooldownSec: z.number().int().nonnegative(), // min seconds between ads
    })
    .default({ energyPerDay: 6, coinReward: 25000, coinPerDay: 10, cooldownSec: 30 }),
});
export type GameConfig = z.infer<typeof gameConfigSchema>;

/* ============================= User ============================== */

export const userLevelsSchema = z.object({
  multitap: z.number().int().nonnegative(),
  energyLimit: z.number().int().nonnegative(),
  recharge: z.number().int().nonnegative(),
  autoFarm: z.number().int().nonnegative(),
});
export type UserLevels = z.infer<typeof userLevelsSchema>;

/** The player fields safe to send to the client. */
export const userPublicSchema = z.object({
  telegramId: z.number(),
  username: z.string().optional(),
  firstName: z.string().optional(),
  lastName: z.string().optional(),
  photoUrl: z.string().optional(),
  balance: z.number(),
  totalEarned: z.number(),
  claimable: z.number(), // reserved for the B3 on-chain claim
  energy: z.number(),
  levels: userLevelsSchema,
  referralCount: z.number().int().nonnegative(),
  dailyStreak: z.number().int().nonnegative(),
  notificationsEnabled: z.boolean(),
});
export type UserPublic = z.infer<typeof userPublicSchema>;

/* ============================= Tasks ============================= */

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

/* =========================== API DTOs =========================== */

/** Per-upgrade snapshot for the boosts screen. */
export const upgradeStateSchema = z.object({
  key: upgradeKeySchema,
  level: z.number().int(),
  value: z.number(),
  nextCost: z.number().nullable(), // null when maxed
  nextValue: z.number().nullable(),
  maxed: z.boolean(),
});
export type UpgradeState = z.infer<typeof upgradeStateSchema>;

/** Full game state the client renders — user + effective (computed) stats. */
export const dailyStateSchema = z.object({
  canClaim: z.boolean(),
  streak: z.number().int(),
  nextReward: z.number(),
});
export type DailyState = z.infer<typeof dailyStateSchema>;

export const gameStateSchema = z.object({
  user: userPublicSchema,
  coinsPerTap: z.number(),
  maxEnergy: z.number(),
  regenPerSec: z.number(),
  upgrades: z.array(upgradeStateSchema),
  daily: dailyStateSchema,
  canSpin: z.boolean(), // daily free spin available today
  serverTime: z.number(), // epoch ms, so the client can predict energy locally
});
export type GameState = z.infer<typeof gameStateSchema>;

/** A batch of taps collected on the client. `batchId` lets the server ignore a retried batch. */
export const tapRequestSchema = z.object({
  batchId: z.string().uuid(),
  taps: z.number().int().positive().max(10_000),
});
export type TapRequest = z.infer<typeof tapRequestSchema>;

export const tapResponseSchema = z.object({
  applied: z.number().int().nonnegative(), // how many taps the server actually counted
  energy: z.number(),
});
export type TapResponse = z.infer<typeof tapResponseSchema>;

export const upgradeRequestSchema = z.object({
  key: upgradeKeySchema,
});
export type UpgradeRequest = z.infer<typeof upgradeRequestSchema>;

/* ========================= Leaderboard ========================= */

export const leaderboardScopeSchema = z.enum(['global', 'weekly']);
export type LeaderboardScope = z.infer<typeof leaderboardScopeSchema>;

export const leaderboardEntrySchema = z.object({
  rank: z.number().int().positive(),
  telegramId: z.number(),
  name: z.string(),
  totalEarned: z.number(),
});
export type LeaderboardEntry = z.infer<typeof leaderboardEntrySchema>;

export const leaderboardSchema = z.object({
  scope: leaderboardScopeSchema,
  top: z.array(leaderboardEntrySchema),
  me: leaderboardEntrySchema.nullable(),
  total: z.number().int().nonnegative(),
});
export type Leaderboard = z.infer<typeof leaderboardSchema>;

/* ======================= Game engine (pure) ======================= */
/* These are the ONE implementation of the game math, shared by the server
 * (authoritative) and the client (local prediction between syncs).       */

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
  else if (today === last) streak = currentStreak; // already claimed today
  else if (today - last === 1) streak = currentStreak + 1; // consecutive day
  else streak = 1; // missed a day → reset
  const idx = Math.min(Math.max(streak - 1, 0), rewards.length - 1);
  return { canClaim, streak, nextReward: rewards[idx] ?? 0 };
}

/* ========================= Default config ========================= */

function table(values: number[], costs: number[]): UpgradeLevel[] {
  return values.map((value, level) => ({ level, value, cost: costs[level] ?? 0 }));
}

export const DEFAULT_GAME_CONFIG: GameConfig = {
  baseCoinsPerTap: 1,
  baseMaxEnergy: 1000,
  baseRegenPerSec: 1,
  referralBonus: 5000,
  referralPercent: 10,
  autoFarmCapHours: 3,
  upgrades: {
    // coins per tap
    multitap: table(
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
      [0, 1000, 2500, 5000, 10000, 25000, 50000, 100000, 250000, 500000],
    ),
    // max energy
    energyLimit: table(
      [1000, 1500, 2000, 2500, 3000, 4000, 5000, 6500, 8000, 10000],
      [0, 1000, 2500, 5000, 10000, 25000, 50000, 100000, 250000, 500000],
    ),
    // energy regen per second
    recharge: table([1, 2, 3, 4, 5, 6], [0, 2000, 5000, 15000, 50000, 150000]),
    // auto-farm coins per second
    autoFarm: table([0, 1, 2, 4, 8, 16], [0, 50000, 150000, 500000, 1500000, 5000000]),
  },
  dailyRewards: [500, 1000, 2500, 5000, 15000, 25000, 100000],
  ads: { energyPerDay: 6, coinReward: 25000, coinPerDay: 10, cooldownSec: 30 },
};

/* ========================= Social DTOs ========================= */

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

export const dailyResultSchema = z.object({
  reward: z.number(),
  day: z.number().int(),
  state: gameStateSchema,
});
export type DailyResult = z.infer<typeof dailyResultSchema>;

/** Generic "claimed a reward, here's your new state" response (tasks, etc.). */
export const claimResultSchema = z.object({
  reward: z.number(),
  state: gameStateSchema,
});
export type ClaimResult = z.infer<typeof claimResultSchema>;

/* ========================= Store (Telegram Stars) ========================= */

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

/* ========================= Clans / Squads ========================= */

export const clanMemberSchema = z.object({
  telegramId: z.number(),
  name: z.string(),
  totalEarned: z.number(),
});
export type ClanMember = z.infer<typeof clanMemberSchema>;

export const clanSummarySchema = z.object({
  id: z.string(),
  name: z.string(),
  emoji: z.string(),
  memberCount: z.number().int(),
  totalEarned: z.number(),
  rank: z.number().int(),
});
export type ClanSummary = z.infer<typeof clanSummarySchema>;

export const clanDetailSchema = clanSummarySchema.extend({
  members: z.array(clanMemberSchema),
  isOwner: z.boolean(),
});
export type ClanDetail = z.infer<typeof clanDetailSchema>;

export const CLAN_CREATE_COST = 50_000;

/* ========================= Mini-games (spin) ========================= */

export interface SpinPrize {
  label: string;
  kind: 'coins' | 'energy';
  amount: number;
  weight: number;
}

/** The wheel segments (shared by client for rendering + server for weighted pick). */
export const SPIN_PRIZES: SpinPrize[] = [
  { label: '2K', kind: 'coins', amount: 2_000, weight: 30 },
  { label: '5K', kind: 'coins', amount: 5_000, weight: 22 },
  { label: '⚡', kind: 'energy', amount: 0, weight: 15 },
  { label: '10K', kind: 'coins', amount: 10_000, weight: 14 },
  { label: '25K', kind: 'coins', amount: 25_000, weight: 10 },
  { label: '50K', kind: 'coins', amount: 50_000, weight: 5 },
  { label: '100K', kind: 'coins', amount: 100_000, weight: 3 },
  { label: '🎁', kind: 'coins', amount: 250_000, weight: 1 },
];

/* ========================= Battle Pass ========================= */

export const battlePassTierSchema = z.object({
  level: z.number().int(),
  free: z.number().nonnegative(), // free-track coin reward
  premium: z.number().nonnegative(), // premium-track coin reward
});
export type BattlePassTier = z.infer<typeof battlePassTierSchema>;

/** The season definition (admin-editable, stored server-side). */
export const battlePassSchema = z.object({
  seasonId: z.number().int(),
  title: z.string(),
  endsAt: z.number(), // epoch ms
  xpPerLevel: z.number().positive(), // coins earned to advance one level
  premiumPriceStars: z.number().int().positive(),
  tiers: z.array(battlePassTierSchema),
});
export type BattlePass = z.infer<typeof battlePassSchema>;

export const battlePassTierStateSchema = battlePassTierSchema.extend({
  unlocked: z.boolean(),
  freeClaimed: z.boolean(),
  premiumClaimed: z.boolean(),
});
export type BattlePassTierState = z.infer<typeof battlePassTierStateSchema>;

/** Client-facing progress for the current player. */
export const battlePassStateSchema = z.object({
  seasonId: z.number().int(),
  title: z.string(),
  endsAt: z.number(),
  xp: z.number(),
  level: z.number().int(),
  xpPerLevel: z.number(),
  xpIntoLevel: z.number(), // progress toward the next level
  premium: z.boolean(),
  premiumPriceStars: z.number().int(),
  tiers: z.array(battlePassTierStateSchema),
});
export type BattlePassState = z.infer<typeof battlePassStateSchema>;

export const DEFAULT_BATTLE_PASS: BattlePass = {
  seasonId: 1,
  title: 'Season 1 · Genesis',
  endsAt: 1798675200000, // 2026-12-31
  xpPerLevel: 100_000,
  premiumPriceStars: 100,
  tiers: Array.from({ length: 20 }, (_, i) => {
    const level = i + 1;
    return { level, free: level * 5_000, premium: level * 15_000 };
  }),
};

/* ========================= $TAP Token (B3) ========================= */

/** Coins that must be earned to unlock 1 claimable $TAP. */
export const TAP_COIN_RATE = 100_000;

export function claimableTap(totalEarned: number, tapClaimed: number): number {
  return Math.max(0, Math.floor(totalEarned / TAP_COIN_RATE) - tapClaimed);
}

export const tokenStateSchema = z.object({
  rate: z.number(), // coins per $TAP
  totalEarned: z.number(),
  claimed: z.number(), // $TAP already sent on-chain
  claimable: z.number(), // $TAP available to claim now
  walletAddress: z.string().nullable(),
});
export type TokenState = z.infer<typeof tokenStateSchema>;
