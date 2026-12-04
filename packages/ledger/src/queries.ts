import { eq, inArray, sql } from 'drizzle-orm';
import type { LedgerDb } from './client.js';
import { accounts } from './schema.js';

export interface Balance {
  balance: number;
  totalEarned: number;
}

export async function getBalance(db: LedgerDb, key: string): Promise<Balance> {
  const [row] = await db
    .select({ balance: accounts.balance, totalEarned: accounts.totalEarned })
    .from(accounts)
    .where(eq(accounts.key, key));
  return row ?? { balance: 0, totalEarned: 0 };
}

export async function getBalances(db: LedgerDb, keys: string[]): Promise<Map<string, Balance>> {
  if (keys.length === 0) return new Map();
  const rows = await db
    .select({ key: accounts.key, balance: accounts.balance, totalEarned: accounts.totalEarned })
    .from(accounts)
    .where(inArray(accounts.key, keys));
  return new Map(rows.map((r) => [r.key, { balance: r.balance, totalEarned: r.totalEarned }]));
}

/** Coins held by players and coins ever earned, across every user account. */
export async function getSupply(db: LedgerDb): Promise<Balance> {
  const [row] = await db
    .select({
      balance: sql<string>`coalesce(sum(${accounts.balance}), 0)`,
      totalEarned: sql<string>`coalesce(sum(${accounts.totalEarned}), 0)`,
    })
    .from(accounts)
    .where(eq(accounts.kind, 'user'));
  return { balance: Number(row.balance), totalEarned: Number(row.totalEarned) };
}
