import { Router } from 'express';
import { adRewardTypeSchema } from '@tap/shared';
import { telegramAuth, type AuthedRequest } from '../../common/middleware/auth.js';
import { rateLimit } from '../../common/middleware/rate-limit.js';
import { User } from '../user/user.model.js';
import { grantAdReward } from './ads.service.js';

export const adsRouter: Router = Router();

adsRouter.use(telegramAuth);

// POST /ads/reward — grant the reward after a rewarded ad completes. Body { type }.
// (MVP trusts the client + caps/cooldown; a production hardening is Adsgram's
//  server-side reward callback, which would call this path with a verified userid.)
adsRouter.post('/reward', rateLimit('ads', 10, 60_000), async (req: AuthedRequest, res) => {
  const parsed = adRewardTypeSchema.safeParse(req.body?.type);
  const type = parsed.success ? parsed.data : 'energy';
  const user = await User.findById(req.userId);
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  const result = await grantAdReward(user, type);
  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }
  res.json(result.state);
});
