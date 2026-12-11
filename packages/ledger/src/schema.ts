import { sql } from 'drizzle-orm';
import {
  bigint,
  bigserial,
  check,
  index,
  pgEnum,
  pgTable,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const accountKind = pgEnum('account_kind', ['user', 'system']);

// `balance` and `total_earned` are maintained by the ledger functions in the same
// transaction that inserts the entry, so reads never have to sum the entries table.
export const accounts = pgTable(
  'accounts',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    key: text('key').notNull().unique(),
    kind: accountKind('kind').notNull().default('user'),
    balance: bigint('balance', { mode: 'number' }).notNull().default(0),
    totalEarned: bigint('total_earned', { mode: 'number' }).notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // System accounts (the reward pool) go negative by design; players never can.
    check('accounts_user_balance_non_negative', sql`${t.kind} = 'system' or ${t.balance} >= 0`),
  ],
);

// One row moves `amount` out of the debit account and into the credit account.
export const ledgerEntries = pgTable(
  'ledger_entries',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    debitAccountId: bigint('debit_account_id', { mode: 'number' })
      .notNull()
      .references(() => accounts.id),
    creditAccountId: bigint('credit_account_id', { mode: 'number' })
      .notNull()
      .references(() => accounts.id),
    amount: bigint('amount', { mode: 'number' }).notNull(),
    reason: text('reason').notNull(),
    idempotencyKey: text('idempotency_key').notNull().unique(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check('ledger_entries_amount_positive', sql`${t.amount} > 0`),
    check('ledger_entries_distinct_accounts', sql`${t.debitAccountId} <> ${t.creditAccountId}`),
    index('ledger_entries_debit_idx').on(t.debitAccountId, t.createdAt),
    index('ledger_entries_credit_idx').on(t.creditAccountId, t.createdAt),
  ],
);

export type Account = typeof accounts.$inferSelect;
export type LedgerEntry = typeof ledgerEntries.$inferSelect;
