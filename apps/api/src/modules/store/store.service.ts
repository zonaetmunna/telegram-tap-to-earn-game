import { effectiveStats, type StoreProduct } from '@tap/shared';
import { bot } from '../bot/bot.js';
import { getConfig } from '../game-config/game-config.service.js';
import { getSeason, unlockPremium } from '../battlepass/battlepass.service.js';
import { refillEnergy } from '../tap/tap.service.js';
import { User } from '../user/user.model.js';
import { getLevels } from '../user/user.service.js';
import { earn } from '../wallet/wallet.service.js';
import { Purchase } from './purchase.model.js';

export const PRODUCTS: StoreProduct[] = [
  {
    id: 'energy-full',
    title: 'Full Energy',
    desc: 'Instantly refill your energy',
    icon: '⚡',
    stars: 25,
    kind: 'energy',
    amount: 0,
  },
  {
    id: 'coins-small',
    title: 'Pouch of Coins',
    desc: '+50,000 coins',
    icon: '🪙',
    stars: 15,
    kind: 'coins',
    amount: 50_000,
  },
  {
    id: 'coins-medium',
    title: 'Bag of Coins',
    desc: '+250,000 coins',
    icon: '💰',
    stars: 50,
    kind: 'coins',
    amount: 250_000,
  },
  {
    id: 'coins-large',
    title: 'Chest of Coins',
    desc: '+1,500,000 coins',
    icon: '🧰',
    stars: 150,
    kind: 'coins',
    amount: 1_500_000,
  },
  {
    id: 'bp-premium',
    title: 'Premium Battle Pass',
    desc: 'Unlock the premium reward track',
    icon: '🎟️',
    stars: 100,
    kind: 'premium',
    amount: 0,
  },
];

/** Products shown in the in-app store grid (battle-pass premium is bought from its own screen). */
export function storeProducts(): StoreProduct[] {
  return PRODUCTS.filter((p) => p.kind !== 'premium');
}

export function findProduct(id: string): StoreProduct | undefined {
  return PRODUCTS.find((p) => p.id === id);
}

/** Create a Telegram Stars invoice link. Null if the bot/product is unavailable. */
export async function createInvoice(userId: string, productId: string): Promise<string | null> {
  const product = findProduct(productId);
  if (!product || !bot) return null;
  // Premium pass price is admin-editable via the season config — keep the invoice in sync.
  const stars = product.kind === 'premium' ? (await getSeason()).premiumPriceStars : product.stars;
  const payload = `${product.id}:${userId}`;
  return bot.api.createInvoiceLink(
    product.title,
    product.desc,
    payload,
    '', // provider token — empty for Telegram Stars
    'XTR',
    [{ label: product.title, amount: stars }],
  );
}

/** Apply a completed purchase (called from the bot's successful_payment handler).
 *  `chargeId` is Telegram's payment id, so a redelivered update can't credit twice. */
export async function applyPurchase(payload: string, chargeId: string): Promise<void> {
  const [productId, userId] = payload.split(':');
  const product = findProduct(productId ?? '');
  if (!product || !userId) return;
  const user = await User.findById(userId);
  if (!user) return;

  if (product.kind === 'premium') {
    await unlockPremium(user); // persists internally
  } else if (product.kind === 'energy') {
    const config = await getConfig();
    await refillEnergy(user.telegramId, effectiveStats(config, getLevels(user)).maxEnergy);
  } else {
    await earn(user.telegramId, product.amount, `store:${product.id}`, `purchase:${chargeId}`);
  }
  await Purchase.create({
    telegramId: user.telegramId,
    productId: product.id,
    stars: product.stars,
  });
}
