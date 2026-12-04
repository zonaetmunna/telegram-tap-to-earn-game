import { Router } from 'express';
import { telegramAuth, type AuthedRequest } from '../../common/middleware/auth.js';
import { User } from '../user/user.model.js';
import { buildTokenState, claimTokens, connectWallet } from './token.service.js';

export const tokenRouter: Router = Router();

tokenRouter.use(telegramAuth);

// GET /token — $TAP balance, claimable amount, connected wallet.
tokenRouter.get('/', async (req: AuthedRequest, res) => {
  const user = await User.findById(req.userId);
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  res.json(await buildTokenState(user));
});

// POST /token/wallet — body { address } → connect/replace the TON wallet.
tokenRouter.post('/wallet', async (req: AuthedRequest, res) => {
  const user = await User.findById(req.userId);
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  const result = await connectWallet(user, String(req.body?.address ?? ''));
  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }
  res.json(await buildTokenState(user));
});

// POST /token/claim — move claimable $TAP on-chain (scaffold tx).
tokenRouter.post('/claim', async (req: AuthedRequest, res) => {
  const user = await User.findById(req.userId);
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  const result = await claimTokens(user);
  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }
  res.json({ amount: result.amount, txHash: result.txHash, state: result.state });
});
