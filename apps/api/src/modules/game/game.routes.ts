import { Router } from 'express';
import { tapRequestSchema, upgradeRequestSchema } from '@tap/shared';
import { telegramAuth, type AuthedRequest } from '../../common/middleware/auth.js';
import { rateLimit } from '../../common/middleware/rate-limit.js';
import { User } from '../user/user.model.js';
import { applyTapBatch, buyUpgrade, claimDaily, collectOffline, spin } from './game.service.js';
import { buildGameState } from '../user/user.service.js';

export const gameRouter: Router = Router();

gameRouter.use(telegramAuth);

// GET /game/state — current balance, energy, levels, upgrade table + stats.
gameRouter.get('/state', async (req: AuthedRequest, res) => {
  const user = await User.findById(req.userId);
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  res.json(await buildGameState(user));
});

// POST /game/tap — a client batch; body { batchId, taps }. The per-user token bucket in
// Redis does the real limiting; this only stops request floods.
gameRouter.post('/tap', rateLimit('tap', 20, 1000), async (req: AuthedRequest, res) => {
  const parsed = tapRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid tap request' });
    return;
  }
  const user = await User.findById(req.userId);
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  res.json(await applyTapBatch(user, parsed.data));
});

// POST /game/upgrade — buy the next level of an upgrade; body { key }.
gameRouter.post('/upgrade', async (req: AuthedRequest, res) => {
  const parsed = upgradeRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid upgrade request' });
    return;
  }
  const user = await User.findById(req.userId);
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  const result = await buyUpgrade(user, parsed.data.key);
  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }
  res.json(result.state);
});

// POST /game/claim-daily — claim the daily streak reward.
gameRouter.post('/claim-daily', async (req: AuthedRequest, res) => {
  const user = await User.findById(req.userId);
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  const result = await claimDaily(user);
  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }
  res.json({ reward: result.reward, day: result.day, state: result.state });
});

// POST /game/spin — daily free spin-the-wheel.
gameRouter.post('/spin', async (req: AuthedRequest, res) => {
  const user = await User.findById(req.userId);
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  const result = await spin(user);
  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }
  res.json({ index: result.index, state: result.state });
});

// POST /game/claim-offline — collect auto-farm earnings accrued while away.
gameRouter.post('/claim-offline', async (req: AuthedRequest, res) => {
  const user = await User.findById(req.userId);
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  const earned = await collectOffline(user);
  res.json({ earned, state: await buildGameState(user) });
});

// POST /game/settings — update player preferences (e.g. notifications). Body { notificationsEnabled }.
gameRouter.post('/settings', async (req: AuthedRequest, res) => {
  const user = await User.findById(req.userId);
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  if (typeof req.body?.notificationsEnabled === 'boolean') {
    user.notificationsEnabled = req.body.notificationsEnabled;
    await user.save();
  }
  res.json(await buildGameState(user));
});
