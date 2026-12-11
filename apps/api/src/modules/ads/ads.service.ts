import { effectiveStats, type AdRewardType, type GameState } from '@tap/shared';
import { getConfig } from '../game-config/game-config.service.js';
import { refillEnergy } from '../tap/tap.service.js';
import type { UserDoc } from '../user/user.model.js';
import { buildGameState, getLevels } from '../user/user.service.js';
import { earn } from '../wallet/wallet.service.js';

const DAY_MS = 86_400_000;

export type AdResult = { ok: true; state: GameState } | { ok: false; error: string };

/** Grant a rewarded-ad reward with per-day caps + a cooldown (anti-abuse). */
export async function grantAdReward(user: UserDoc, type: AdRewardType): Promise<AdResult> {
  const config = await getConfig();
  const now = Date.now();
  const today = Math.floor(now / DAY_MS);

  const prev = user.adUsage;
  const usage =
    prev && prev.dayKey === today
      ? {
          dayKey: today,
          energy: prev.energy ?? 0,
          coins: prev.coins ?? 0,
          lastAt: prev.lastAt ?? null,
        }
      : { dayKey: today, energy: 0, coins: 0, lastAt: prev?.lastAt ?? null };

  if (usage.lastAt && now - new Date(usage.lastAt).getTime() < config.ads.cooldownSec * 1000) {
    return { ok: false, error: 'Please wait a moment before the next ad' };
  }

  if (type === 'energy') {
    if (usage.energy >= config.ads.energyPerDay) {
      return { ok: false, error: "You've used all ad energy refills for today" };
    }
    await refillEnergy(user.telegramId, effectiveStats(config, getLevels(user)).maxEnergy);
    usage.energy += 1;
  } else {
    if (usage.coins >= config.ads.coinPerDay) {
      return { ok: false, error: "You've claimed all coin ads for today" };
    }
    usage.coins += 1;
    await earn(
      user.telegramId,
      config.ads.coinReward,
      'ad',
      `ad:${user.telegramId}:${today}:${usage.coins}`,
    );
  }

  usage.lastAt = new Date(now);
  user.adUsage = usage;
  await user.save();
  return { ok: true, state: await buildGameState(user) };
}
