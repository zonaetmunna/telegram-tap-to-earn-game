# telegram-tap-to-earn-game

A Telegram Mini App clicker (Notcoin / Hamster style) with off-chain coins, built as a pnpm monorepo. Taps run through Redis; every coin balance is a row in a double-entry ledger in PostgreSQL.

[Spec](docs/SPEC.md) · [Development](docs/development.md) · [Deploy](docs/deploy.md)

## Stack

- **API:** Node, Express 5, TypeScript, grammY bot in the same process
- **Data:** MongoDB (player profiles, tasks, clans, config), PostgreSQL + Drizzle ORM (coin ledger), Redis (taps, energy, pending coins, leaderboard)
- **Frontends:** React 19, Vite, Tailwind v4, shadcn/ui, TanStack Query

## Layout

```text
apps/
  miniapp/   game Mini App
  admin/     admin panel
  api/       Express API + bot
    src/modules/tap/          Redis token bucket, energy, flush into the ledger
    src/modules/wallet/       earn / spend / balance on top of @tap/ledger
    src/modules/leaderboard/  Redis sorted sets
packages/
  shared/    @tap/shared: Zod schemas, types, pure game math
  ledger/    @tap/ledger: Drizzle schema, SQL migrations, credit() / transfer() / getBalance()
```

## Run locally

Needs MongoDB, PostgreSQL and Redis running locally (defaults in `apps/api/.env.example`).

```bash
pnpm install
pnpm build:packages                       # @tap/shared + @tap/ledger
cp apps/api/.env.example apps/api/.env
DATABASE_URL=postgres://tap:tap@127.0.0.1:5432/tap pnpm db:migrate
pnpm seed                                 # game config, admin user, sample tasks

pnpm dev                                  # api :4000, miniapp :5173, admin :5174
```

## Environment (apps/api)

| Variable | Purpose |
| --- | --- |
| `MONGODB_URI` | player profiles and game data |
| `DATABASE_URL` | Postgres ledger |
| `REDIS_URL` | taps, energy, leaderboard (required) |
| `TAP_MAX_PER_SEC`, `TAP_BURST_SEC` | per-player token bucket: refill rate and how many seconds of taps it can hold |
| `TAP_FLUSH_MS` | how often pending coins are written to the ledger |
| `JWT_SECRET`, `BOT_TOKEN`, `BOT_USERNAME`, `MINIAPP_URL`, `CORS_ORIGINS` | auth, bot, CORS |

## How taps become coins

The client never sends a balance. It collects taps for about 1.5 seconds and sends a batch with a random `batchId`.

1. A Lua script in Redis refills the player's token bucket and energy, accepts `min(taps, tokens, energy)`, and adds the coins to a `pending` counter. A repeated `batchId` returns the first answer instead of counting again.
2. Every `TAP_FLUSH_MS` the API moves each player's pending coins into an in-flight slot with a new flush id and calls `credit()` with the idempotency key `taps:<telegramId>:<flushId>`. If the process dies mid-flush, the next run finds the same slot and the ledger ignores the duplicate key.
3. `credit()` inserts one `ledger_entries` row (rewards account to player account) and updates both `accounts.balance` columns in the same transaction. Spending (upgrades, clans) is a `transfer()` to the sink account that fails if the balance would go negative.
4. After the ledger write, `ZINCRBY` adds the amount to the global and weekly leaderboards. `GET /leaderboard` reads the top 100 with `ZREVRANGE` and the caller's position with `ZREVRANK`.

```mermaid
sequenceDiagram
    participant C as Mini App
    participant A as API
    participant R as Redis
    participant P as Postgres ledger

    C->>A: POST /game/tap { batchId, taps }
    A->>R: tapBatch (token bucket + energy)
    R-->>A: applied, energy
    A-->>C: applied, energy
    Note over A,R: every TAP_FLUSH_MS
    A->>R: claimPending (pending to in-flight)
    A->>P: credit(key taps:id:flushId)
    P-->>A: committed
    A->>R: finishFlush (ZINCRBY boards, clear in-flight)
    C->>A: GET /leaderboard
    A->>R: ZREVRANGE 0 99, ZREVRANK me
```

The balance shown to the player is the ledger balance plus whatever is still pending in Redis, so coins don't appear to lag behind taps.
