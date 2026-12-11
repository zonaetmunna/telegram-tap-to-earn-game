import { sql } from 'drizzle-orm';
import { createLedgerDb } from '../src/index.js';

export const { db, close } = createLedgerDb(process.env.TEST_DATABASE_URL!);

/** Remove every entry and player account, and zero the system accounts. */
export async function resetLedger(): Promise<void> {
  await db.execute(sql`truncate ledger_entries`);
  await db.execute(sql`delete from accounts where kind = 'user'`);
  await db.execute(sql`update accounts set balance = 0, total_earned = 0`);
}

/** Sum of every balance (must be 0) and how far any balance is from its entries. */
export async function ledgerHealth() {
  const [row] = await db.execute<{ total: string; drift: string; negative: string }>(sql`
    with moved as (
      select a.id, a.balance,
        coalesce((select sum(amount) from ledger_entries where credit_account_id = a.id), 0)
        - coalesce((select sum(amount) from ledger_entries where debit_account_id = a.id), 0) as net
      from accounts a
    )
    select
      (select coalesce(sum(balance), 0) from accounts) as total,
      (select count(*) from moved where balance <> net) as drift,
      (select count(*) from accounts where kind = 'user' and balance < 0) as negative
  `);
  return { total: Number(row.total), drift: Number(row.drift), negative: Number(row.negative) };
}
