import { randomUUID } from 'node:crypto';
import { REWARDS_ACCOUNT, SINK_ACCOUNT, credit, getBalance, getSupply } from '@tap/ledger';
import type { EffectiveStats } from '@tap/shared';
import { describe, expect, it } from 'vitest';
import { ledger, userAccount } from '../src/infra/ledger.js';
import { redis } from '../src/infra/redis.js';
import { GLOBAL_KEY } from '../src/modules/leaderboard/leaderboard.service.js';
import { flushAll, flushUser } from '../src/modules/tap/tap-flush.service.js';
import { recordTapBatch, unflushedCoins } from '../src/modules/tap/tap.service.js';
import { earn, getWallet, spend } from '../src/modules/wallet/wallet.service.js';

const stats: EffectiveStats = {
  coinsPerTap: 1,
  maxEnergy: 1000,
  regenPerSec: 3,
  autoFarmPerSec: 0,
};

async function expectBalancedLedger(): Promise<void> {
  const rewards = await getBalance(ledger, REWARDS_ACCOUNT);
  const sink = await getBalance(ledger, SINK_ACCOUNT);
  const players = await getSupply(ledger);
  expect(players.balance + rewards.balance + sink.balance).toBe(0);
}

describe('tap flush', () => {
  it('moves pending taps into the ledger and onto the leaderboard', async () => {
    await recordTapBatch(7, randomUUID(), 30, stats);
    expect(await flushUser(7)).toBe(30);

    expect((await getBalance(ledger, userAccount(7))).balance).toBe(30);
    expect(await unflushedCoins(7)).toBe(0);
    expect(Number(await redis.zscore(GLOBAL_KEY, '7'))).toBe(30);
    expect(await redis.sismember('tap:dirty', '7')).toBe(0);
    await expectBalancedLedger();
  });

  it('credits a flush once even when several flushers race', async () => {
    await recordTapBatch(7, randomUUID(), 40, stats);
    await Promise.all([flushUser(7), flushUser(7), flushUser(7), flushAll()]);

    expect((await getBalance(ledger, userAccount(7))).balance).toBe(40);
    expect(Number(await redis.zscore(GLOBAL_KEY, '7'))).toBe(40);
    await expectBalancedLedger();
  });

  it('reuses the same idempotency key after a crash between ledger and Redis', async () => {
    await recordTapBatch(7, randomUUID(), 25, stats);
    // Claim the slot and write the ledger, but never call finishFlush.
    const [flushId, amount] = (await redis.claimPending('tap:7', 'tap:dirty', randomUUID(), '7'))!;
    await credit(ledger, {
      to: userAccount(7),
      amount: Number(amount),
      reason: 'taps',
      idempotencyKey: `taps:7:${flushId}`,
    });

    await flushUser(7);
    expect((await getBalance(ledger, userAccount(7))).balance).toBe(25);
    expect(Number(await redis.zscore(GLOBAL_KEY, '7'))).toBe(25);
  });
});

describe('spending while tapping', () => {
  it('never takes a balance below zero', async () => {
    await earn(7, 100, 'daily', 'daily:7:1');
    const taps = Array.from({ length: 10 }, () => recordTapBatch(7, randomUUID(), 4, stats));
    const spends = Array.from({ length: 10 }, (_, i) =>
      spend(7, 30, 'upgrade:test', `upgrade:7:${i}`),
    );
    const flushes = Array.from({ length: 5 }, () => flushAll());

    const [, paid] = await Promise.all([
      Promise.all(taps),
      Promise.all(spends),
      Promise.all(flushes),
    ]);
    await flushUser(7);

    const charged = paid.filter(Boolean).length * 30;
    const { balance } = await getBalance(ledger, userAccount(7));
    expect(balance).toBeGreaterThanOrEqual(0);
    expect(balance).toBe(100 + 40 - charged);
    expect((await getWallet(7)).balance).toBe(balance);
    await expectBalancedLedger();
  });
});
