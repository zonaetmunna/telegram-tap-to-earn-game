import { Redis } from 'ioredis';
import { env } from '../config/env.js';

// Taps, energy, pending coins and the leaderboard all live here, so Redis is required.
export const redis = new Redis(env.REDIS_URL, { lazyConnect: true, maxRetriesPerRequest: 2 });

export async function connectRedis(): Promise<void> {
  await redis.connect();
  console.log('redis connected');
}
