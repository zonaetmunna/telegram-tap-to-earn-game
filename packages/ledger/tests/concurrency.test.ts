import { sql } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  InsufficientFundsError,
  SINK_ACCOUNT,
  credit,
  getBalance,
  transfer,
} from '../src/index.js';
import { close, db, ledgerHealth, resetLedger } from './db.js';

beforeEach(resetLedger);
afterAll(close);

describe('concurrent postings', () => {
  it('lets only as many parallel spends through as the balance covers', async () => {
    await credit(db, { to: 'user:1', amount: 100, reason: 'taps', idempotencyKey: 'seed' });

    const results = await Promise.allSettled(
      Array.from({ length: 25 }, (_, i) =>
        transfer(db, {
          from: 'user:1',
          to: SINK_ACCOUNT,
          amount: 10,
          reason: 'upgrade',
          idempotencyKey: `s${i}`,
        }),
      ),
    );

    const ok = results.filter((r) => r.status === 'fulfilled');
    const refused = results.filter(
      (r) => r.status === 'rejected' && r.reason instanceof InsufficientFundsError,
    );
    expect(ok).toHaveLength(10);
    expect(refused).toHaveLength(15);
    expect((await getBalance(db, 'user:1')).balance).toBe(0);
    expect(await ledgerHealth()).toEqual({ total: 0, drift: 0, negative: 0 });
  });

  it('stays balanced when taps are credited while the player spends', async () => {
    const work = Array.from({ length: 40 }, (_, i) =>
      i % 2 === 0
        ? credit(db, { to: 'user:1', amount: 7, reason: 'taps', idempotencyKey: `c${i}` })
        : transfer(db, {
            from: 'user:1',
            to: SINK_ACCOUNT,
            amount: 9,
            reason: 'upgrade',
            idempotencyKey: `s${i}`,
          }),
    );
    const results = await Promise.allSettled(work);

    const spent = results.filter((r, i) => i % 2 === 1 && r.status === 'fulfilled').length;
    for (const r of results) {
      if (r.status === 'rejected') expect(r.reason).toBeInstanceOf(InsufficientFundsError);
    }
    expect((await getBalance(db, 'user:1')).balance).toBe(20 * 7 - spent * 9);
    expect(await ledgerHealth()).toEqual({ total: 0, drift: 0, negative: 0 });
  });

  it('applies a key only once when the same posting races itself', async () => {
    const results = await Promise.all(
      Array.from({ length: 10 }, () =>
        credit(db, { to: 'user:1', amount: 50, reason: 'taps', idempotencyKey: 'taps:1:flush-a' }),
      ),
    );
    expect(results.filter((r) => r.applied)).toHaveLength(1);
    expect((await getBalance(db, 'user:1')).balance).toBe(50);
  });

  it('has a database constraint that blocks a negative player balance', async () => {
    await credit(db, { to: 'user:1', amount: 5, reason: 'taps', idempotencyKey: 'c' });
    await expect(
      db.execute(sql`update accounts set balance = -1 where key = 'user:1'`),
    ).rejects.toMatchObject({ cause: { constraint_name: 'accounts_user_balance_non_negative' } });
  });
});
