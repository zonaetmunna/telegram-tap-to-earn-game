import type { Result } from 'ioredis';
import { redis } from '../../infra/redis.js';

// Refills the player's token bucket and energy, applies as many taps as both allow,
// and adds the coins to the pending counter. A batch id seen before returns the
// stored result, so a client retry never counts the same taps twice.
const TAP_BATCH = `
local now = tonumber(ARGV[1])
local taps = tonumber(ARGV[2])
local rate = tonumber(ARGV[3])
local capacity = rate * tonumber(ARGV[4])
local maxEnergy = tonumber(ARGV[5])
local regen = tonumber(ARGV[6])
local coinsPerTap = tonumber(ARGV[7])

local state = redis.call('HMGET', KEYS[1], 'tokens', 'tokens_at', 'energy', 'energy_at')
local tokens = tonumber(state[1]) or capacity
local tokensAt = tonumber(state[2]) or now
local energy = tonumber(state[3]) or maxEnergy
local energyAt = tonumber(state[4]) or now

tokens = math.min(capacity, tokens + math.max(0, now - tokensAt) / 1000 * rate)
energy = math.min(maxEnergy, energy + math.max(0, now - energyAt) / 1000 * regen)

local seen = redis.call('GET', KEYS[2])
if seen then
  return { tonumber(seen), math.floor(energy) }
end

local applied = math.min(taps, math.floor(tokens), math.floor(energy))
tokens = tokens - applied
energy = energy - applied
redis.call('HSET', KEYS[1], 'tokens', tokens, 'tokens_at', now, 'energy', energy, 'energy_at', now)
if applied > 0 then
  redis.call('HINCRBY', KEYS[1], 'pending', math.floor(applied * coinsPerTap))
  redis.call('SADD', KEYS[3], ARGV[8])
end
redis.call('SET', KEYS[2], applied, 'EX', 600)
return { applied, math.floor(energy) }
`;

// Moves pending coins into an in-flight slot tagged with a flush id. If a previous
// flush never finished, its slot is returned instead so the retry reuses the same
// ledger idempotency key.
const CLAIM_PENDING = `
local inflight = redis.call('HMGET', KEYS[1], 'flush_id', 'flush_amount')
if inflight[1] then
  return { inflight[1], inflight[2] }
end
local pending = tonumber(redis.call('HGET', KEYS[1], 'pending') or '0')
if pending <= 0 then
  redis.call('SREM', KEYS[2], ARGV[2])
  return false
end
redis.call('HSET', KEYS[1], 'flush_id', ARGV[1], 'flush_amount', pending, 'pending', 0)
return { ARGV[1], tostring(pending) }
`;

// Runs after the ledger write. Guarded by the flush id so a second flusher that
// retried the same slot can't bump the leaderboard twice.
const FINISH_FLUSH = `
if redis.call('HGET', KEYS[1], 'flush_id') ~= ARGV[1] then
  return 0
end
local amount = tonumber(redis.call('HGET', KEYS[1], 'flush_amount'))
redis.call('ZINCRBY', KEYS[2], amount, ARGV[2])
redis.call('ZINCRBY', KEYS[3], amount, ARGV[2])
redis.call('EXPIRE', KEYS[3], ARGV[3])
redis.call('HDEL', KEYS[1], 'flush_id', 'flush_amount')
if tonumber(redis.call('HGET', KEYS[1], 'pending') or '0') <= 0 then
  redis.call('SREM', KEYS[4], ARGV[2])
end
return amount
`;

redis.defineCommand('tapBatch', { numberOfKeys: 3, lua: TAP_BATCH });
redis.defineCommand('claimPending', { numberOfKeys: 2, lua: CLAIM_PENDING });
redis.defineCommand('finishFlush', { numberOfKeys: 4, lua: FINISH_FLUSH });

declare module 'ioredis' {
  interface RedisCommander<Context> {
    tapBatch(
      stateKey: string,
      batchKey: string,
      dirtyKey: string,
      now: number,
      taps: number,
      ratePerSec: number,
      burstSec: number,
      maxEnergy: number,
      regenPerSec: number,
      coinsPerTap: number,
      member: string,
    ): Result<[number, number], Context>;
    claimPending(
      stateKey: string,
      dirtyKey: string,
      flushId: string,
      member: string,
    ): Result<[string, string] | null, Context>;
    finishFlush(
      stateKey: string,
      globalKey: string,
      weeklyKey: string,
      dirtyKey: string,
      flushId: string,
      member: string,
      weeklyTtlSec: number,
    ): Result<number, Context>;
  }
}
