import { Bot, InlineKeyboard, webhookCallback } from 'grammy';
import { env, isProd } from '../../config/env.js';
import { applyPurchase } from '../store/store.service.js';

/** The in-process Telegram bot. Null until BOT_TOKEN is set. */
export const bot = env.BOT_TOKEN ? new Bot(env.BOT_TOKEN) : null;

// In production, receive updates via webhook (works on hosts that sleep on idle,
// like Render's free tier — an incoming update wakes the service). In dev, long-poll.
const publicUrl = env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || '';
export const useWebhook = Boolean(bot && isProd && publicUrl);
export const WEBHOOK_PATH = '/telegram/webhook';

const secretToken =
  (env.WEBHOOK_SECRET || env.BOT_TOKEN || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40) ||
  'dev-secret';

/** Express middleware that receives Telegram updates (production webhook mode). */
export const webhookHandler =
  bot && useWebhook ? webhookCallback(bot, 'express', { secretToken }) : null;

function registerHandlers(b: Bot): void {
  b.command('start', async (ctx) => {
    const keyboard = new InlineKeyboard().webApp('🎮 Play', env.MINIAPP_URL);
    await ctx.reply(
      'Welcome to *Tap-to-Earn*! 🪙\n\nTap the coin, buy boosts, invite friends and climb the leaderboard.',
      { parse_mode: 'Markdown', reply_markup: keyboard },
    );
  });

  b.command('help', (ctx) =>
    ctx.reply('Open the app with the Play button, then tap to earn. /start to begin.'),
  );

  // Telegram Stars payments: approve the checkout, then grant the purchase.
  b.on('pre_checkout_query', (ctx) => ctx.answerPreCheckoutQuery(true));
  b.on('message:successful_payment', async (ctx) => {
    const payment = ctx.message.successful_payment;
    await applyPurchase(payment.invoice_payload, payment.telegram_payment_charge_id);
    await ctx.reply('✅ Thanks for your purchase! Your reward has been added.');
  });

  b.catch((err) => console.error('Bot error:', err.error));
}

export async function startBot(): Promise<void> {
  if (!bot) {
    console.warn(
      'BOT_TOKEN is not set, so the Telegram bot is disabled. Get a token from @BotFather to enable it.',
    );
    return;
  }

  registerHandlers(bot);

  if (useWebhook) {
    await bot.api.setWebhook(`${publicUrl}${WEBHOOK_PATH}`, { secret_token: secretToken });
    console.log(`bot webhook registered at ${publicUrl}${WEBHOOK_PATH}`);
    return;
  }

  // Dev: clear any stale webhook, then long-poll.
  await bot.api.deleteWebhook().catch(() => {});
  void bot.start({
    onStart: (i) => console.log(`bot @${i.username} polling`),
  });
}
