import { getBalances } from '@tap/ledger';
import { type ReferralInfo } from '@tap/shared';
import { env } from '../../config/env.js';
import { ledger, userAccount } from '../../infra/ledger.js';
import { User, type UserDoc } from '../user/user.model.js';

export async function getReferrals(user: UserDoc): Promise<ReferralInfo> {
  const docs = await User.find({ referredBy: user.telegramId })
    .select('telegramId username firstName')
    .limit(100)
    .lean();
  const balances = await getBalances(ledger, docs.map((f) => userAccount(f.telegramId)));

  return {
    count: user.referralCount,
    inviteLink: `https://t.me/${env.BOT_USERNAME}?startapp=ref_${user.telegramId}`,
    friends: docs
      .map((f) => ({
        telegramId: f.telegramId,
        name: f.firstName ?? f.username ?? 'Player',
        totalEarned: balances.get(userAccount(f.telegramId))?.totalEarned ?? 0,
      }))
      .sort((a, b) => b.totalEarned - a.totalEarned),
  };
}
