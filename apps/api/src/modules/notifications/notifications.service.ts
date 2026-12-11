import { InlineKeyboard } from 'grammy';
import { dayNumber, effectiveStats } from '@tap/shared';
import { env } from '../../config/env.js';
import { bot } from '../bot/bot.js';
import { getConfig } from '../game-config/game-config.service.js';
import { User } from '../user/user.model.js';
import { readEnergy } from '../tap/tap.service.js';
import { getLevels } from '../user/user.service.js';

const INACTIVE_MS = 20 * 60 * 1000; // only nudge players idle ≥ 20 min
const BATCH = 50; // cap per run (production should use a proper queue)
const INTERVAL_MS = 5 * 60 * 1000;

function playKeyboard() {
  return new InlineKeyboard().webApp('🎮 Play', env.MINIAPP_URL);
}

async function send(telegramId: number, text: string): Promise<boolean> {
  if (!bot) return false;
  try {
    await bot.api.sendMessage(telegramId, text, { reply_markup: playKeyboard() });
    return true;
  } catch {
    return false; // user blocked the bot, deleted account, etc.
  }
}

/** One pass: DM idle players whose energy is full or whose daily reward is ready. */
export async function runReengagement(): Promise<{ energy: number; daily: number }> {
  if (!bot) return { energy: 0, daily: 0 };
  const config = await getConfig();
  const now = Date.now();
  const cutoff = new Date(now - INACTIVE_MS);
  const today = dayNumber(now);
  let energy = 0;
  let daily = 0;

  // Energy full
  const energyUsers = await User.find({
    notificationsEnabled: true,
    isBanned: false,
    lastSeenAt: { $lt: cutoff },
    notifiedEnergyAt: null,
  }).limit(BATCH);
  for (const u of energyUsers) {
    const stats = effectiveStats(config, getLevels(u));
    if ((await readEnergy(u.telegramId, stats)) >= stats.maxEnergy) {
      if (await send(u.telegramId, '⚡ Your energy is full! Come back and tap to earn 🪙')) {
        u.notifiedEnergyAt = new Date(now);
        await u.save();
        energy++;
      }
    }
  }

  // Daily reward ready
  const dailyUsers = await User.find({
    notificationsEnabled: true,
    isBanned: false,
    lastSeenAt: { $lt: cutoff },
    notifiedDailyKey: { $ne: today },
  }).limit(BATCH);
  for (const u of dailyUsers) {
    const lastKey = u.lastDailyAt ? dayNumber(u.lastDailyAt.getTime()) : null;
    if (lastKey === null || today > lastKey) {
      if (await send(u.telegramId, '🎁 Your daily reward is ready to claim!')) {
        u.notifiedDailyKey = today;
        await u.save();
        daily++;
      }
    }
  }

  return { energy, daily };
}

/** Start the recurring re-engagement job (no-op without a bot). */
export function startReengagementJob(): void {
  if (!bot) return;
  setInterval(() => {
    void runReengagement()
      .then((r) => {
        if (r.energy || r.daily)
          console.log(`re-engagement: ${r.energy} energy · ${r.daily} daily`);
      })
      .catch((e) => console.error('re-engagement error:', e));
  }, INTERVAL_MS);
  console.log('re-engagement job started (every 5m)');
}
