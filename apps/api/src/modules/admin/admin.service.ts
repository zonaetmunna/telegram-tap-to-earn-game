import { randomUUID } from 'node:crypto';
import { SINK_ACCOUNT, credit, getBalance, getBalances, getSupply, transfer } from '@tap/ledger';
import { ledger, userAccount } from '../../infra/ledger.js';
import { Purchase } from '../store/purchase.model.js';
import { TaskModel } from '../task/task.model.js';
import { TokenClaim } from '../token/token.model.js';
import { User } from '../user/user.model.js';

export async function dashboard() {
  const dayAgo = new Date(Date.now() - 86_400_000);
  const [users, active24h, supply, topRef, purchaseAgg, sponsorAgg, flagged, tokenAgg] =
    await Promise.all([
    User.estimatedDocumentCount(),
    User.countDocuments({ lastSeenAt: { $gte: dayAgo } }),
    getSupply(ledger),
    User.find({ referralCount: { $gt: 0 } })
      .sort({ referralCount: -1 })
      .limit(5)
      .select('firstName username referralCount')
      .lean(),
    Purchase.aggregate<{ stars: number; count: number }>([
      { $group: { _id: null, stars: { $sum: '$stars' }, count: { $sum: 1 } } },
    ]),
    TaskModel.aggregate<{ adRevenue: number }>([
      { $group: { _id: null, adRevenue: { $sum: '$spent' } } },
    ]),
    User.countDocuments({ flagged: true }),
    TokenClaim.aggregate<{ tap: number; count: number }>([
      { $group: { _id: null, tap: { $sum: '$amount' }, count: { $sum: 1 } } },
    ]),
  ]);
  const purchases = purchaseAgg[0] ?? { stars: 0, count: 0 };
  const tokens = tokenAgg[0] ?? { tap: 0, count: 0 };
  return {
    users,
    active24h,
    coinsInCirculation: supply.balance,
    totalEarned: supply.totalEarned,
    starsRevenue: purchases.stars,
    purchases: purchases.count,
    adRevenue: sponsorAgg[0]?.adRevenue ?? 0,
    flagged,
    tapClaimed: tokens.tap,
    tapClaims: tokens.count,
    topReferrers: topRef.map((u) => ({
      name: u.firstName ?? u.username ?? 'Player',
      referralCount: u.referralCount ?? 0,
    })),
  };
}

export async function listUsers(search: string, page: number, flagged = false, limit = 20) {
  const filter: Record<string, unknown> = {};
  if (search) {
    filter.$or = [{ username: new RegExp(search, 'i') }, { firstName: new RegExp(search, 'i') }];
  }
  if (flagged) filter.flagged = true;
  const [items, total] = await Promise.all([
    User.find(filter)
      .sort({ createdAt: -1 })
      .skip(page * limit)
      .limit(limit)
      .select('telegramId username firstName referralCount isBanned flagged flagReasons')
      .lean(),
    User.countDocuments(filter),
  ]);
  const balances = await getBalances(ledger, items.map((u) => userAccount(u.telegramId)));
  return {
    items: items.map((u) => ({
      id: String(u._id),
      telegramId: u.telegramId,
      name: u.firstName ?? u.username ?? 'Player',
      username: u.username ?? '',
      balance: balances.get(userAccount(u.telegramId))?.balance ?? 0,
      totalEarned: balances.get(userAccount(u.telegramId))?.totalEarned ?? 0,
      referralCount: u.referralCount ?? 0,
      isBanned: u.isBanned ?? false,
      flagged: u.flagged ?? false,
      flagReasons: u.flagReasons ?? [],
    })),
    total,
    page,
  };
}

export async function updateUser(
  id: string,
  patch: { isBanned?: boolean; balanceDelta?: number; clearFlags?: boolean },
) {
  const user = await User.findById(id);
  if (!user) return null;
  if (typeof patch.isBanned === 'boolean') user.isBanned = patch.isBanned;
  if (patch.clearFlags) {
    user.flagged = false;
    user.flagReasons = [];
  }
  await user.save();
  if (typeof patch.balanceDelta === 'number') await adjustBalance(user.telegramId, patch.balanceDelta);
  const { balance } = await getBalance(ledger, userAccount(user.telegramId));
  return { id: String(user._id), balance, isBanned: user.isBanned, flagged: user.flagged };
}

/** Manual correction. Doesn't count toward earnings, and never takes a player below zero. */
async function adjustBalance(telegramId: number, delta: number): Promise<void> {
  const account = userAccount(telegramId);
  const idempotencyKey = `admin:${randomUUID()}`;
  if (delta > 0) {
    await credit(ledger, { to: account, amount: delta, reason: 'admin', idempotencyKey, countAsEarned: false });
    return;
  }
  const { balance } = await getBalance(ledger, account);
  const amount = Math.min(-delta, balance);
  if (amount > 0) {
    await transfer(ledger, { from: account, to: SINK_ACCOUNT, amount, reason: 'admin', idempotencyKey });
  }
}
