import { randomUUID } from 'node:crypto';
import {
  InsufficientFundsError,
  SINK_ACCOUNT,
  credit,
  getBalance,
  getBalances,
  getSupply,
  transfer,
} from '@tap/ledger';
import { ledger, userAccount } from '../../infra/ledger.js';
import { bumpLeaderboard } from '../leaderboard/leaderboard.service.js';
import { flushUser } from '../tap/tap-flush.service.js';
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

/** Settled ledger balances for many players at once (lists and rankings). */
export async function getWallets(telegramIds: number[]): Promise<Map<number, Wallet>> {
  const balances = await getBalances(ledger, telegramIds.map(userAccount));
  return new Map(
    telegramIds.map((id) => [id, balances.get(userAccount(id)) ?? { balance: 0, totalEarned: 0 }]),
  );
}

/** Reward the player. The idempotency key makes a repeated claim a no-op; returns false then. */
export async function earn(
  telegramId: number,
  amount: number,
  reason: string,
  idempotencyKey: string,
): Promise<boolean> {
  if (amount <= 0) return false;
  const { applied } = await credit(ledger, {
    to: userAccount(telegramId),
    amount,
    reason,
    idempotencyKey,
  });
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

/** Manual correction. Doesn't count toward earnings, and never takes a player below zero. */
export async function adjustBalance(telegramId: number, delta: number): Promise<void> {
  const account = userAccount(telegramId);
  const idempotencyKey = `admin:${randomUUID()}`;
  if (delta > 0) {
    await credit(ledger, {
      to: account,
      amount: delta,
      reason: 'admin',
      idempotencyKey,
      countAsEarned: false,
    });
    return;
  }
  const { balance } = await getBalance(ledger, account);
  const amount = Math.min(-delta, balance);
  if (amount > 0) {
    await transfer(ledger, {
      from: account,
      to: SINK_ACCOUNT,
      amount,
      reason: 'admin',
      idempotencyKey,
    });
  }
}

/** Coins held by players and coins ever earned, for the admin dashboard. */
export function getCoinSupply(): Promise<Wallet> {
  return getSupply(ledger);
}
