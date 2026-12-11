import { randomUUID } from 'node:crypto';
import type { EffectiveStats } from '@tap/shared';
import { describe, expect, it } from 'vitest';
import { recordTapBatch, unflushedCoins } from '../src/modules/tap/tap.service.js';

const stats: EffectiveStats = {
  coinsPerTap: 2,
  maxEnergy: 1000,
  regenPerSec: 3,
  autoFarmPerSec: 0,
};
// TAP_MAX_PER_SEC=15 and TAP_BURST_SEC=3 in vitest.config.ts.
const BUCKET = 45;

describe('tap token bucket', () => {
  it('caps a spam batch at the bucket size', async () => {
    const result = await recordTapBatch(1, randomUUID(), 10_000, stats);
    expect(result.applied).toBe(BUCKET);
    expect(await unflushedCoins(1)).toBe(BUCKET * stats.coinsPerTap);
  });

  it('refuses further taps once the bucket is empty', async () => {
    await recordTapBatch(1, randomUUID(), BUCKET, stats);
    const next = await recordTapBatch(1, randomUUID(), 20, stats);
    expect(next.applied).toBeLessThanOrEqual(1);
  });

  it('never applies more than the bucket when batches arrive together', async () => {
    const results = await Promise.all(
      Array.from({ length: 30 }, () => recordTapBatch(1, randomUUID(), 10, stats)),
    );
    const applied = results.reduce((sum, r) => sum + r.applied, 0);
    expect(applied).toBeGreaterThanOrEqual(BUCKET);
    expect(applied).toBeLessThanOrEqual(BUCKET + 2);
  });

  it('counts a retried batch id only once', async () => {
    const batchId = randomUUID();
    const first = await recordTapBatch(1, batchId, 10, stats);
    const retry = await recordTapBatch(1, batchId, 10, stats);
    expect(retry.applied).toBe(first.applied);
    expect(await unflushedCoins(1)).toBe(10 * stats.coinsPerTap);
  });

  it('stops at the energy limit', async () => {
    const tired = { ...stats, maxEnergy: 12 };
    const result = await recordTapBatch(1, randomUUID(), 40, tired);
    expect(result).toEqual({ applied: 12, energy: 0 });
  });

  it('keeps each player in their own bucket', async () => {
    await recordTapBatch(1, randomUUID(), 10_000, stats);
    const other = await recordTapBatch(2, randomUUID(), 10, stats);
    expect(other.applied).toBe(10);
  });
});
