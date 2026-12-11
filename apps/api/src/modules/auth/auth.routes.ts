import { Router } from 'express';
import { env, isProd } from '../../config/env.js';
import { verifyInitData, type TgUser } from '../../common/init-data.js';
import { signAdminToken, signUserToken, verifyPassword } from '../../common/security.js';
import { AdminUser } from '../admin/admin-user.model.js';
import { collectOffline } from '../game/game.service.js';
import { recordActivity } from '../analytics/analytics.service.js';
import { buildGameState, upsertUser } from '../user/user.service.js';

export const authRouter: Router = Router();

/** POST /auth/telegram
 *  Body: { initData: string }  — the raw Telegram Mini App initData.
 *  In non-production, { devUser: { id, ... } } is accepted so the app can run
 *  outside Telegram during development. */
authRouter.post('/telegram', async (req, res) => {
  const { initData, devUser } = req.body ?? {};

  let tg: TgUser | null = null;
  let startParam: string | undefined;

  const verified =
    typeof initData === 'string' && env.BOT_TOKEN ? verifyInitData(initData, env.BOT_TOKEN) : null;
  if (verified) {
    tg = verified.user;
    startParam = verified.startParam;
  } else if (!isProd && devUser?.id) {
    tg = devUser as TgUser;
    startParam = typeof req.body?.startParam === 'string' ? req.body.startParam : undefined;
  }

  if (!tg) {
    res.status(401).json({ error: 'Invalid initData' });
    return;
  }

  const user = await upsertUser(tg, startParam, req.ip);
  void recordActivity(user.telegramId);
  if (user.isBanned) {
    res.status(403).json({ error: 'Banned' });
    return;
  }
  const offlineEarned = await collectOffline(user);
  const token = signUserToken(user.id, tg.id);
  const state = await buildGameState(user);
  res.json({ token, state, offlineEarned });
});

// POST /auth/admin/login — email + password → admin JWT.
authRouter.post('/admin/login', async (req, res) => {
  const { email, password } = req.body ?? {};
  if (typeof email !== 'string' || typeof password !== 'string') {
    res.status(400).json({ error: 'Missing credentials' });
    return;
  }
  const admin = await AdminUser.findOne({ email });
  if (!admin || !verifyPassword(password, admin.passwordHash)) {
    res.status(401).json({ error: 'Invalid credentials' });
    return;
  }
  const token = signAdminToken(admin.id, admin.role ?? 'admin');
  res.json({ token, admin: { email: admin.email, name: admin.name, role: admin.role } });
});
