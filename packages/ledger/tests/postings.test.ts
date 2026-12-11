import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  InsufficientFundsError,
  REWARDS_ACCOUNT,
  SINK_ACCOUNT,
  credit,
  getBalance,
  getSupply,
  transfer,
} from '../src/index.js';
import { close, db, ledgerHealth, resetLedger } from './db.js';

beforeEach(resetLedger);
afterAll(close);

describe('credit', () => {
  it('mints coins from the rewards account and keeps the ledger balanced', async () => {
    await credit(db, { to: 'user:1', amount: 500, reason: 'taps', idempotencyKey: 'k1' });
    await credit(db, { to: 'user:2', amount: 200, reason: 'daily', idempotencyKey: 'k2' });

    expect(await getBalance(db, 'user:1')).toEqual({ balance: 500, totalEarned: 500 });
    expect((await getBalance(db, REWARDS_ACCOUNT)).balance).toBe(-700);
    expect(await getSupply(db)).toEqual({ balance: 700, totalEarned: 700 });
    expect(await ledgerHealth()).toEqual({ total: 0, drift: 0, negative: 0 });
  });

  it('ignores a repeated idempotency key', async () => {
    const first = await credit(db, {
      to: 'user:1',
      amount: 100,
      reason: 'taps',
      idempotencyKey: 'same',
    });
    const again = await credit(db, {
      to: 'user:1',
      amount: 100,
      reason: 'taps',
      idempotencyKey: 'same',
    });

    expect(first.applied).toBe(true);
    expect(again.applied).toBe(false);
    expect((await getBalance(db, 'user:1')).balance).toBe(100);
  });

  it('can skip totalEarned for manual corrections', async () => {
    await credit(db, {
      to: 'user:1',
      amount: 50,
      reason: 'admin',
      idempotencyKey: 'a',
      countAsEarned: false,
    });
    expect(await getBalance(db, 'user:1')).toEqual({ balance: 50, totalEarned: 0 });
  });

  it.each([0, -5, 1.5])('rejects amount %s', async (amount) => {
    await expect(
      credit(db, { to: 'user:1', amount, reason: 'taps', idempotencyKey: `bad:${amount}` }),
    ).rejects.toThrow(RangeError);
  });
});

describe('transfer', () => {
  it('moves coins to the sink when the player can afford it', async () => {
    await credit(db, { to: 'user:1', amount: 300, reason: 'taps', idempotencyKey: 'c' });
    await transfer(db, {
      from: 'user:1',
      to: SINK_ACCOUNT,
      amount: 120,
      reason: 'upgrade',
      idempotencyKey: 't',
    });

    expect(await getBalance(db, 'user:1')).toEqual({ balance: 180, totalEarned: 300 });
    expect((await getBalance(db, SINK_ACCOUNT)).balance).toBe(120);
    expect(await ledgerHealth()).toEqual({ total: 0, drift: 0, negative: 0 });
  });

  it('refuses to overdraw and writes nothing', async () => {
    await credit(db, { to: 'user:1', amount: 100, reason: 'taps', idempotencyKey: 'c' });
    await expect(
      transfer(db, {
        from: 'user:1',
        to: SINK_ACCOUNT,
        amount: 101,
        reason: 'upgrade',
        idempotencyKey: 't',
      }),
    ).rejects.toThrow(InsufficientFundsError);

    expect((await getBalance(db, 'user:1')).balance).toBe(100);
    // The failed key is free again because the whole transaction rolled back.
    const retry = await transfer(db, {
      from: 'user:1',
      to: SINK_ACCOUNT,
      amount: 100,
      reason: 'upgrade',
      idempotencyKey: 't',
    });
    expect(retry.applied).toBe(true);
    expect((await getBalance(db, 'user:1')).balance).toBe(0);
  });

  it('refuses to spend from an account that never earned anything', async () => {
    await expect(
      transfer(db, {
        from: 'user:9',
        to: SINK_ACCOUNT,
        amount: 1,
        reason: 'upgrade',
        idempotencyKey: 't',
      }),
    ).rejects.toThrow(InsufficientFundsError);
    expect(await ledgerHealth()).toEqual({ total: 0, drift: 0, negative: 0 });
  });
});
