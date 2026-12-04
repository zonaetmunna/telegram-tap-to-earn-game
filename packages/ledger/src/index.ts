import { and, eq, gte, inArray, or, sql } from 'drizzle-orm';
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema.js';
import { accounts, ledgerEntries } from './schema.js';

export * from './schema.js';

export type LedgerDb = PostgresJsDatabase<typeof schema>;
type Tx = Parameters<Parameters<LedgerDb['transaction']>[0]>[0];

// Coins are minted out of the rewards account and burned into the sink, so the
// sum of every balance in the table is always zero.
export const REWARDS_ACCOUNT = 'system:rewards';
export const SINK_ACCOUNT = 'system:sink';

export interface Balance {
  balance: number;
  totalEarned: number;
}

export interface PostResult {
  // false when the idempotency key was already used; nothing was written.
  applied: boolean;
}

export class InsufficientFundsError extends Error {
  constructor(readonly accountKey: string) {
    super(`insufficient funds in ${accountKey}`);
    this.name = 'InsufficientFundsError';
  }
}

export function createLedgerDb(url: string) {
  const client = postgres(url, { max: 10 });
  return { db: drizzle({ client, schema }), close: () => client.end() };
}

async function accountId(tx: Tx, key: string): Promise<number> {
  const kind = key.startsWith('system:') ? 'system' : 'user';
  await tx.insert(accounts).values({ key, kind }).onConflictDoNothing({ target: accounts.key });
  const [row] = await tx.select({ id: accounts.id }).from(accounts).where(eq(accounts.key, key));
  return row.id;
}

async function debitAccount(tx: Tx, id: number, key: string, amount: number): Promise<void> {
  const rows = await tx
    .update(accounts)
    .set({ balance: sql`${accounts.balance} - ${amount}`, updatedAt: sql`now()` })
    .where(and(eq(accounts.id, id), or(eq(accounts.kind, 'system'), gte(accounts.balance, amount))))
    .returning({ id: accounts.id });
  if (rows.length === 0) throw new InsufficientFundsError(key);
}

async function creditAccount(tx: Tx, id: number, amount: number, countAsEarned: boolean): Promise<void> {
  await tx
    .update(accounts)
    .set({
      balance: sql`${accounts.balance} + ${amount}`,
      ...(countAsEarned ? { totalEarned: sql`${accounts.totalEarned} + ${amount}` } : {}),
      updatedAt: sql`now()`,
    })
    .where(eq(accounts.id, id));
}

interface PostInput {
  from: string;
  to: string;
  amount: number;
  reason: string;
  idempotencyKey: string;
  countAsEarned: boolean;
}

async function post(db: LedgerDb, input: PostInput): Promise<PostResult> {
  if (!Number.isSafeInteger(input.amount) || input.amount <= 0) {
    throw new RangeError(`invalid amount: ${input.amount}`);
  }

  return db.transaction(async (tx) => {
    const fromId = await accountId(tx, input.from);
    const toId = await accountId(tx, input.to);

    const inserted = await tx
      .insert(ledgerEntries)
      .values({
        debitAccountId: fromId,
        creditAccountId: toId,
        amount: input.amount,
        reason: input.reason,
        idempotencyKey: input.idempotencyKey,
      })
      .onConflictDoNothing({ target: ledgerEntries.idempotencyKey })
      .returning({ id: ledgerEntries.id });
    if (inserted.length === 0) return { applied: false };

    // Lock rows in id order so two opposite transfers can't deadlock each other.
    const legs = [
      { id: fromId, debit: true },
      { id: toId, debit: false },
    ].sort((a, b) => a.id - b.id);
    for (const leg of legs) {
      if (leg.debit) await debitAccount(tx, leg.id, input.from, input.amount);
      else await creditAccount(tx, leg.id, input.amount, input.countAsEarned);
    }
    return { applied: true };
  });
}

/** Mint coins into an account. Counts toward `totalEarned` unless told otherwise. */
export function credit(
  db: LedgerDb,
  input: { to: string; amount: number; reason: string; idempotencyKey: string; countAsEarned?: boolean },
): Promise<PostResult> {
  return post(db, { ...input, from: REWARDS_ACCOUNT, countAsEarned: input.countAsEarned ?? true });
}

/** Move coins between two accounts. Throws InsufficientFundsError if `from` can't cover it. */
export function transfer(
  db: LedgerDb,
  input: { from: string; to: string; amount: number; reason: string; idempotencyKey: string },
): Promise<PostResult> {
  return post(db, { ...input, countAsEarned: false });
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
