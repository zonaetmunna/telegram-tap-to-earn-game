import { Router } from 'express';
import { telegramAuth, type AuthedRequest } from '../../common/middleware/auth.js';
import { User } from '../user/user.model.js';
import { createClan, joinClan, leaderboard, leaveClan, myClan } from './clan.service.js';

export const clanRouter: Router = Router();

clanRouter.use(telegramAuth);

async function findUser(req: AuthedRequest) {
  return User.findById(req.userId);
}

clanRouter.get('/', async (_req, res) => {
  res.json(await leaderboard());
});

clanRouter.get('/mine', async (req: AuthedRequest, res) => {
  const user = await findUser(req);
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  res.json(await myClan(user));
});

clanRouter.post('/', async (req: AuthedRequest, res) => {
  const user = await findUser(req);
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  const result = await createClan(
    user,
    String(req.body?.name ?? ''),
    String(req.body?.emoji ?? ''),
  );
  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }
  res.json(result.data);
});

clanRouter.post('/leave', async (req: AuthedRequest, res) => {
  const user = await findUser(req);
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  await leaveClan(user);
  res.json({ ok: true });
});

clanRouter.post('/:id/join', async (req: AuthedRequest, res) => {
  const user = await findUser(req);
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  const result = await joinClan(user, String(req.params.id));
  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }
  res.json(result.data);
});
