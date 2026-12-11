import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().default(4000),
  MONGODB_URI: z.string().default('mongodb://127.0.0.1:15462/tap'),
  REDIS_URL: z.string().default('redis://127.0.0.1:15461'),
  DATABASE_URL: z.string().default('postgres://tap:tap@127.0.0.1:15460/tap'),
  // Anti-cheat: a player's tap bucket refills at TAP_MAX_PER_SEC and holds TAP_BURST_SEC worth of taps.
  TAP_MAX_PER_SEC: z.coerce.number().int().positive().default(15),
  TAP_BURST_SEC: z.coerce.number().int().positive().default(3),
  TAP_FLUSH_MS: z.coerce.number().int().positive().default(2000),
  JWT_SECRET: z.string().default('dev-secret-change-me'),
  BOT_TOKEN: z.string().optional(),
  BOT_USERNAME: z.string().default('your_bot'),
  MINIAPP_URL: z.string().default('http://localhost:5173'),
  CORS_ORIGINS: z.string().default('*'),
  // Public https URL of THIS api (for the Telegram webhook in production).
  // Render injects RENDER_EXTERNAL_URL automatically, so this is usually optional.
  PUBLIC_URL: z.string().optional(),
  WEBHOOK_SECRET: z.string().optional(),
  ADMIN_EMAIL: z.string().default('admin@tap.local'),
  ADMIN_PASSWORD: z.string().default('admin12345'),
});

export const env = envSchema.parse(process.env);
export const isProd = env.NODE_ENV === 'production';
