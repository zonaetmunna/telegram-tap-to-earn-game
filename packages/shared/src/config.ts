import { z } from 'zod';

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
