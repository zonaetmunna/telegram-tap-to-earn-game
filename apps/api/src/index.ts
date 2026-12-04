import { createApp } from './app.js';
import { env } from './config/env.js';
import { connectDb } from './infra/db.js';
import { closeLedger } from './infra/ledger.js';
import { connectRedis, redis } from './infra/redis.js';
import { startBot } from './modules/bot/bot.js';
import { startReengagementJob } from './modules/notifications/notifications.service.js';
import { startTapFlusher } from './modules/tap/tap-flush.service.js';

async function main(): Promise<void> {
  await connectDb();
  await connectRedis();
  await startBot();
  startReengagementJob();
  const stopFlusher = startTapFlusher();

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    console.log(`🚀 API on http://localhost:${env.PORT}`);
  });

  // Write pending tap coins to the ledger before the process goes away.
  const shutdown = async () => {
    server.close();
    await stopFlusher();
    await closeLedger();
    redis.disconnect();
    process.exit(0);
  };
  process.once('SIGTERM', () => void shutdown());
  process.once('SIGINT', () => void shutdown());
}

main().catch((err) => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});
