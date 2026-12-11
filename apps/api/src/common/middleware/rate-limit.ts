import type { NextFunction, Response } from 'express';
import { redis } from '../../infra/redis.js';
import type { AuthedRequest } from './auth.js';

/** Fixed-window request limit per user (or IP), counted in Redis so every API
 *  instance shares the same window. `name` keeps separate routes apart. */
export function rateLimit(name: string, max: number, windowMs: number) {
  return async (req: AuthedRequest, res: Response, next: NextFunction): Promise<void> => {
    const who = req.userId ?? req.ip ?? 'anon';
    const window = Math.floor(Date.now() / windowMs);
    const key = `rl:${name}:${who}:${window}`;

    const count = await redis.incr(key);
    if (count === 1) await redis.pexpire(key, windowMs);
    if (count > max) {
      res.status(429).json({ error: 'Too many requests' });
      return;
    }
    next();
  };
}
