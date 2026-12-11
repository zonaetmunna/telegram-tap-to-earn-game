# Architecture

## Parts

| Part              | What it does                                                                                  |
| ----------------- | --------------------------------------------------------------------------------------------- |
| `apps/miniapp`    | The game inside Telegram. Shows taps instantly, sends them to the API in batches.             |
| `apps/admin`      | Admin panel: users, economy config, tasks, broadcast, leaderboard.                            |
| `apps/api`        | Express API and the grammY bot in one process. Owns every game rule.                          |
| `packages/shared` | Zod schemas, types and the pure game math used by the API and both frontends.                 |
| `packages/ledger` | Drizzle schema, SQL migrations and the ledger functions (`credit`, `transfer`, `getBalance`). |
| MongoDB           | Player profiles, upgrade levels, tasks, clans, battle pass progress, game config.             |
| PostgreSQL        | The coin ledger: `accounts` and `ledger_entries`.                                             |
| Redis             | Tap token buckets, energy, pending coins, leaderboards.                                       |

## Folder map

```text
apps/api/src/
  index.ts              startup, tap flusher, graceful shutdown
  app.ts                Express app and route mounting
  config/env.ts         env vars (zod)
  infra/                db.ts (Mongo), redis.ts, ledger.ts (Postgres client + account keys)
  common/               auth middleware, Redis request rate limit, init-data.ts (Telegram
                        signature check), security.ts (JWT, passwords)
  modules/
    game/               /game routes: state, tap, upgrade, daily, spin, offline
    tap/                tap.scripts.ts (Lua), tap.service.ts (batch, energy),
                        tap-flush.service.ts (Redis -> ledger)
    wallet/             earn, spend, balances; the only module that writes to the ledger
                        apart from the tap flusher
    leaderboard/        Redis sorted sets
    user/ task/ clan/ referral/ battlepass/ ads/ store/ token/ admin/ bot/ notifications/
apps/api/tests/         vitest against real Redis, Postgres, MongoDB (see docs/how-to-run.md)
packages/ledger/
  src/schema.ts         accounts, ledger_entries
  src/client.ts         createLedgerDb
  src/postings.ts       credit, transfer (one transaction each)
  src/queries.ts        getBalance, getBalances, getSupply
  src/migrator.ts       migrateLedger(), used by the migrate script and the tests
  migrations/           SQL migrations (drizzle-kit format)
  tests/                ledger tests against real Postgres
packages/shared/src/    one file per area: config, user, game, engine, leaderboard, ...
docker-compose.yml      Postgres, Redis, MongoDB for dev and tests
apps/miniapp/src/shared/store/
  game.store.ts         zustand store
  tap-sync.ts           sends tap batches
```

## Main flow

```mermaid
flowchart LR
    MA[Mini App] -- tap batches --> API
    MA -- state, upgrades, rewards --> API
    API -- token bucket, energy, pending coins --> R[(Redis)]
    API -- profiles, levels, tasks --> M[(MongoDB)]
    F[tap flusher in API] -- claim pending --> R
    F -- credit with idempotency key --> P[(Postgres ledger)]
    F -- ZINCRBY --> R
    API -- earn / spend --> P
```

## How a tap batch moves through the code

1. `apps/miniapp/src/features/tap/TapScreen.tsx` calls `tap()` on every touch. The store adds coins locally and counts the tap in `pending`.
2. Every 1.5 s `syncTaps` in `shared/store/tap-sync.ts` turns `pending` into a batch `{ batchId, taps }` and posts it to `POST /game/tap`.
3. `modules/game/game.routes.ts` validates the body with `tapRequestSchema` and calls `applyTapBatch` in `game.service.ts`, which works out the player's stats from their upgrade levels.
4. `recordTapBatch` in `tap/tap.service.ts` runs the `tapBatch` Lua script. It refills the token bucket and energy, accepts what both allow, adds the coins to the player's `pending` field, and marks the player in the `tap:dirty` set. The response is `{ applied, energy }`; the client takes back any taps that were refused.
5. `startTapFlusher` (`tap/tap-flush.service.ts`) runs every `TAP_FLUSH_MS`. For each dirty player, `claimPending` moves the coins into an in-flight slot with a new flush id, `credit()` writes them to the ledger with the key `taps:<telegramId>:<flushId>`, and `finishFlush` adds them to the leaderboards and clears the slot.
6. `getWallet` in `wallet/wallet.service.ts` returns the ledger balance plus anything still pending in Redis, so the balance the player sees matches what they tapped.

## Design decisions

**Why a double-entry ledger.** Each `ledger_entries` row moves coins from one account to another, so the total across all accounts is always zero and every coin can be traced back to the reason it was created (`taps`, `daily`, `task`, ...). `accounts.balance` is updated in the same transaction as the entry, so reads stay cheap and the two can't drift. A check constraint stops a player balance from going negative, which makes spending safe under concurrent requests. The unique `idempotency_key` turns retries into no-ops.

**Why a Redis token bucket in Lua.** Taps arrive several times a second per player. Checking rate and energy and adding pending coins has to be one atomic step, otherwise two batches arriving together could both spend the same energy. A Lua script runs atomically inside Redis and needs one round trip. The bucket allows short bursts (network delays bunch taps together) while capping the sustained rate at `TAP_MAX_PER_SEC`.

**Why an in-process flush with idempotency keys.** Writing to Postgres on every batch would put the database on the hot path. Collecting coins in Redis and flushing every couple of seconds keeps ledger writes to one per active player per interval. Running the flusher inside the API avoids another service to deploy. Several API instances can flush at the same time: the claim step is atomic, a retried claim reuses the same flush id, and the ledger ignores a key it has already seen.

**Why MongoDB stays for profiles.** Profiles, levels, tasks, clans and battle pass data are documents that change shape often and are read by id. They don't need transactions across players. Only coins need strict accounting, so only coins moved to Postgres. Every coin change goes through the wallet module, so the two stores meet in one place.
