import { type ReferralInfo } from '@tap/shared';
import { env } from '../../config/env.js';
import { User, type UserDoc } from '../user/user.model.js';
import { getWallets } from '../wallet/wallet.service.js';

export async function getReferrals(user: UserDoc): Promise<ReferralInfo> {
  const docs = await User.find({ referredBy: user.telegramId })
    .select('telegramId username firstName')
    .limit(100)
    .lean();
  const wallets = await getWallets(docs.map((f) => f.telegramId));

  return {
    count: user.referralCount,
    inviteLink: `https://t.me/${env.BOT_USERNAME}?startapp=ref_${user.telegramId}`,
    friends: docs
      .map((f) => ({
        telegramId: f.telegramId,
        name: f.firstName ?? f.username ?? 'Player',
        totalEarned: wallets.get(f.telegramId)?.totalEarned ?? 0,
      }))
      .sort((a, b) => b.totalEarned - a.totalEarned),
  };
}
