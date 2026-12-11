import {
  UPGRADE_KEYS,
  dailyPreview,
  dayNumber,
  effectiveStats,
  statAtLevel,
  type GameState,
  type UpgradeState,
  type UserLevels,
  type UserPublic,
} from '@tap/shared';
import type { TgUser } from '../../common/init-data.js';
import { User, type UserDoc } from './user.model.js';
import { getConfig } from '../game-config/game-config.service.js';
import { evaluateReferral, flagUser } from '../fraud/fraud.service.js';
import { readEnergy } from '../tap/tap.service.js';
import { earn, getWallet, type Wallet } from '../wallet/wallet.service.js';

/** Find or create the player. On first sight, applies a referral bonus if they
 *  arrived via a `ref_<id>` deep link. Energy starts full because Redis has no state yet. */
export async function upsertUser(tg: TgUser, startParam?: string, ip?: string): Promise<UserDoc> {
  const existing = await User.findOne({ telegramId: tg.id });
  if (existing) {
    existing.username = tg.username ?? existing.username;
    existing.firstName = tg.first_name ?? existing.firstName;
    existing.lastName = tg.last_name ?? existing.lastName;
    existing.photoUrl = tg.photo_url ?? existing.photoUrl;
    existing.lastSeenAt = new Date();
    await existing.save();
    return existing;
  }

  const config = await getConfig();
  const user = new User({
    telegramId: tg.id,
    username: tg.username,
    firstName: tg.first_name,
    lastName: tg.last_name,
    photoUrl: tg.photo_url,
    autoFarmLastAt: new Date(),
    signupIp: ip ?? '',
  });

  let rewardReferrer: number | null = null;
  if (startParam?.startsWith('ref_')) {
    const refId = Number(startParam.slice(4));
    const referrer = refId && refId !== tg.id ? await User.findOne({ telegramId: refId }) : null;
    if (referrer) {
      user.referredBy = refId;
      const verdict = await evaluateReferral(referrer, ip);
      if (verdict.grant) rewardReferrer = refId;
      else flagUser(user, `referral:${verdict.reason}`);
    }
  }

  try {
    await user.save();
  } catch (err) {
    // A parallel login created the player first (the Mini App can bootstrap twice);
    // that request also handled the referral, so just return its document.
    const winner = isDuplicateKey(err) ? await User.findOne({ telegramId: tg.id }) : null;
    if (!winner) throw err;
    return winner;
  }

  if (rewardReferrer !== null) {
    await User.updateOne({ telegramId: rewardReferrer }, { $inc: { referralCount: 1 } });
    await earn(tg.id, config.referralBonus, 'referral', `referral:${tg.id}:invitee`);
    await earn(rewardReferrer, config.referralBonus, 'referral', `referral:${tg.id}:referrer`);
  }
  return user;
}

function isDuplicateKey(err: unknown): boolean {
  return typeof err === 'object' && err !== null && 'code' in err && err.code === 11000;
}

/** Normalize the (schema-nullable) levels subdoc into a plain object. */
export function getLevels(user: UserDoc): UserLevels {
  const l = user.levels;
  return {
    multitap: l?.multitap ?? 0,
    energyLimit: l?.energyLimit ?? 0,
    recharge: l?.recharge ?? 0,
    autoFarm: l?.autoFarm ?? 0,
  };
}

function toPublic(user: UserDoc, wallet: Wallet, energy: number): UserPublic {
  return {
    telegramId: user.telegramId,
    username: user.username ?? undefined,
    firstName: user.firstName ?? undefined,
    lastName: user.lastName ?? undefined,
    photoUrl: user.photoUrl ?? undefined,
    balance: wallet.balance,
    totalEarned: wallet.totalEarned,
    claimable: user.claimable,
    energy: Math.floor(energy),
    levels: getLevels(user),
    referralCount: user.referralCount,
    dailyStreak: user.dailyStreak,
    notificationsEnabled: user.notificationsEnabled ?? true,
  };
}

/** Assemble the full client-facing state: user + effective (computed) stats. */
export async function buildGameState(user: UserDoc): Promise<GameState> {
  const config = await getConfig();
  const levels = getLevels(user);
  const stats = effectiveStats(config, levels);
  const now = Date.now();
  const [wallet, energy] = await Promise.all([
    getWallet(user.telegramId),
    readEnergy(user.telegramId, stats),
  ]);

  const upgrades: UpgradeState[] = UPGRADE_KEYS.map((key) => {
    const table = config.upgrades[key];
    const level = levels[key];
    const next = table[level + 1] ?? null;
    return {
      key,
      level,
      value: statAtLevel(table, level, 0),
      nextCost: next?.cost ?? null,
      nextValue: next?.value ?? null,
      maxed: !next,
    };
  });

  const daily = dailyPreview(
    user.dailyStreak,
    user.lastDailyAt ? user.lastDailyAt.getTime() : null,
    now,
    config.dailyRewards,
  );

  return {
    user: toPublic(user, wallet, energy),
    coinsPerTap: stats.coinsPerTap,
    maxEnergy: stats.maxEnergy,
    regenPerSec: stats.regenPerSec,
    upgrades,
    daily,
    canSpin: (user.lastSpinKey ?? 0) !== dayNumber(now),
    serverTime: now,
  };
}
