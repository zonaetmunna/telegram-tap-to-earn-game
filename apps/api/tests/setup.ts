import { sql } from 'drizzle-orm';
import mongoose from 'mongoose';
import { afterAll, beforeAll, beforeEach } from 'vitest';
import { clearConfigCache } from '../src/modules/game-config/game-config.service.js';
import { connectDb } from '../src/infra/db.js';
import { closeLedger, ledger } from '../src/infra/ledger.js';
import { connectRedis, redis } from '../src/infra/redis.js';

beforeAll(async () => {
  await connectDb();
  await connectRedis();
});

beforeEach(async () => {
  await redis.flushdb();
  for (const collection of Object.values(mongoose.connection.collections)) {
    await collection.deleteMany({});
  }
  await ledger.execute(sql`truncate ledger_entries`);
  await ledger.execute(sql`delete from accounts where kind = 'user'`);
  await ledger.execute(sql`update accounts set balance = 0, total_earned = 0`);
  clearConfigCache();
});

afterAll(async () => {
  await mongoose.disconnect();
  await closeLedger();
  redis.disconnect();
});
