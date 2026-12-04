import { InsufficientFundsError, SINK_ACCOUNT, credit, getBalance, transfer } from '@tap/ledger';
import { ledger, userAccount } from '../../infra/ledger.js';
import { bumpLeaderboard } from '../leaderboard/leaderboard.service.js';
import { flushUser } from '../tap/tap.flush.js';
import { unflushedCoins } from '../tap/tap.service.js';

export interface Wallet {
  balance: number;
  totalEarned: number;
}

/** Ledger balance plus taps still waiting in Redis, which is what the player expects to see. */
export async function getWallet(telegramId: number): Promise<Wallet> {
  const [settled, unflushed] = await Promise.all([
    getBalance(ledger, userAccount(telegramId)),
    unflushedCoins(telegramId),
  ]);
  return {
    balance: settled.balance + unflushed,
    totalEarned: settled.totalEarned + unflushed,
  };
}

/** Reward the player. The idempotency key makes a repeated claim a no-op; returns false then. */
export async function earn(
  telegramId: number,
  amount: number,
  reason: string,
  idempotencyKey: string,
): Promise<boolean> {
  if (amount <= 0) return false;
  const { applied } = await credit(ledger, { to: userAccount(telegramId), amount, reason, idempotencyKey });
  if (applied) await bumpLeaderboard(telegramId, amount);
  return applied;
}

/** Charge the player. Returns false if they can't afford it. */
export async function spend(
  telegramId: number,
  amount: number,
  reason: string,
  idempotencyKey: string,
): Promise<boolean> {
  // Settle pending taps first, otherwise coins the player can see aren't spendable yet.
  await flushUser(telegramId);
  try {
    await transfer(ledger, {
      from: userAccount(telegramId),
      to: SINK_ACCOUNT,
      amount,
      reason,
      idempotencyKey,
    });
    return true;
  } catch (err) {
    if (err instanceof InsufficientFundsError) return false;
    throw err;
  }
}
