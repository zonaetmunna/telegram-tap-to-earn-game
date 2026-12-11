# How to run

## Prerequisites

- Node 22 and pnpm 11 (`corepack enable` picks the version from `package.json`)
- Docker, for MongoDB, PostgreSQL and Redis via `docker-compose.yml`

## Setup

```bash
pnpm install --frozen-lockfile
pnpm build:packages                       # builds @tap/shared and @tap/ledger
docker compose up -d --wait               # Postgres :15460, Redis :15461, MongoDB :15462
cp apps/api/.env.example apps/api/.env    # defaults match docker-compose.yml
DATABASE_URL=postgres://tap:tap@127.0.0.1:15460/tap pnpm db:migrate
pnpm seed                                 # game config, admin (admin@tap.local / admin12345), sample tasks
pnpm dev
```

The compose Postgres also creates a `tap_test` database for the tests. Stop the services with
`docker compose down` (add `-v` to delete their data).

## Commands

| Command                                                | What it does                                                      |
| ------------------------------------------------------ | ----------------------------------------------------------------- |
| `pnpm dev`                                             | API on :4000, miniapp on :5173, admin on :5174                    |
| `pnpm dev:api` / `pnpm dev:miniapp` / `pnpm dev:admin` | one app only                                                      |
| `pnpm build`                                           | build every package and app                                       |
| `pnpm lint` / `pnpm typecheck`                         | oxlint (warnings fail) and tsc, every package                     |
| `pnpm test`                                            | ledger and API tests; needs the compose services running          |
| `pnpm format` / `pnpm format:check`                    | prettier                                                          |
| `pnpm db:migrate`                                      | apply ledger migrations (needs `DATABASE_URL`)                    |
| `pnpm --filter @tap/ledger db:generate`                | create a migration after changing `packages/ledger/src/schema.ts` |

## Tests

`pnpm test` runs against the real services, on separate databases: Postgres `tap_test`, Redis
database 1 and MongoDB `tap_test`. Each test starts from empty data. Point them elsewhere with
`TEST_DATABASE_URL`, `TEST_REDIS_URL` and `TEST_MONGODB_URI` (CI does this).

- `packages/ledger/tests`: credits, transfers, idempotency keys, overdraft refusal, 25 parallel
  spends against one balance, and the sum of all balances staying at zero.
- `apps/api/tests`: the Redis tap bucket under spam and parallel batches, the Redis request rate
  limit, tap flushing (including racing flushers and a crash between ledger and Redis), spending
  while tapping, leaderboard order, initData signatures, and an HTTP smoke test of the main flow.

Outside Telegram the miniapp uses a stable dev identity, so it can be played in a normal browser. Quick API check:

```bash
TOKEN=$(curl -s -X POST localhost:4000/auth/telegram -H 'Content-Type: application/json' \
  -d '{"devUser":{"id":42,"first_name":"Dev"}}' | node -pe 'JSON.parse(require("fs").readFileSync(0)).token')
curl -s -X POST localhost:4000/game/tap -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"batchId":"6f1c2b3a-0000-4000-8000-000000000001","taps":20}'
curl -s localhost:4000/leaderboard -H "Authorization: Bearer $TOKEN"
```

## Environment (apps/api/.env)

| Variable                        | Default    | Purpose                                                     |
| ------------------------------- | ---------- | ----------------------------------------------------------- |
| `PORT`                          | `4000`     | API port                                                    |
| `MONGODB_URI`                   | compose    | profiles and game data                                      |
| `DATABASE_URL`                  | compose    | Postgres ledger                                             |
| `REDIS_URL`                     | compose    | taps, energy, leaderboard                                   |
| `TAP_MAX_PER_SEC`               | `15`       | sustained taps per second a player may send                 |
| `TAP_BURST_SEC`                 | `3`        | seconds of taps the bucket can hold                         |
| `TAP_FLUSH_MS`                  | `2000`     | how often pending coins go to the ledger                    |
| `JWT_SECRET`                    | dev value  | signs user and admin tokens                                 |
| `BOT_TOKEN`, `BOT_USERNAME`     | empty      | Telegram bot and initData check; empty means dev login only |
| `MINIAPP_URL`, `CORS_ORIGINS`   | localhost  | bot Play button, allowed origins                            |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | dev values | admin created by `pnpm seed`                                |

Frontends read `VITE_API_URL` (default `http://localhost:4000`).

The API loads `apps/api/.env`. To use another file without editing it, set
`DOTENV_CONFIG_PATH=/path/to/file.env`.

## Deploy

- **API + bot:** Render, from `render.yaml`. The blueprint also creates the `tap-ledger` Postgres database and sets `DATABASE_URL`; migrations run before each start. Set the `sync: false` vars in the dashboard (`MONGODB_URI`, `REDIS_URL`, `BOT_TOKEN`, `MINIAPP_URL`, `CORS_ORIGINS`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`), then run `pnpm seed` once from the Render shell. In production the bot switches to a webhook at `/telegram/webhook` on its own.
- **MongoDB:** Atlas. **Redis:** Upstash or Render Key Value.
- **Frontends:** two Vercel projects with root directories `apps/miniapp` and `apps/admin`, each with `VITE_API_URL` set to the Render URL. Then set Render's `MINIAPP_URL` and `CORS_ORIGINS` to the Vercel URLs, and the Mini App URL in BotFather.

Render's free Postgres expires after 30 days; use a paid plan or an external database for anything long-lived.

## If something doesn't work

| Symptom                                                 | Likely cause and fix                                                                                                            |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `Fatal startup error: ... ECONNREFUSED 127.0.0.1:15461` | Redis is not running. Run `docker compose up -d --wait`, or point `REDIS_URL` at a running instance.                            |
| `Fatal startup error: MongooseServerSelectionError`     | MongoDB is not reachable. Run `docker compose up -d --wait` or fix `MONGODB_URI`. The API won't start without it.               |
| `ECONNREFUSED 127.0.0.1:15460` on the first tap flush   | Postgres is not running or `DATABASE_URL` is wrong.                                                                             |
| `ERR_PNPM_OUTDATED_LOCKFILE` on install                 | A `package.json` changed without the lockfile. Run `pnpm install` and commit `pnpm-lock.yaml`.                                  |
| `Cannot find name 'process'` from tsc                   | TypeScript 6 no longer loads `@types/node` on its own; the package's tsconfig needs `"types": ["node"]`.                        |
| Tests fail with `database "tap_test" does not exist`    | The compose volume is older than `docker/postgres-init.sql`. Run `docker compose down -v && docker compose up -d --wait`.       |
| `E11000 duplicate key ... telegramId` on first login    | Two parallel logins for a new player (React StrictMode runs bootstrap twice). Fixed in `upsertUser`; update to the latest `v2`. |
| `relation "accounts" does not exist`                    | Ledger migrations weren't applied. Run `pnpm db:migrate` with `DATABASE_URL` set.                                               |
| `DATABASE_URL is not set` from `db:migrate`             | The migrate script doesn't read `apps/api/.env`; pass the variable on the command line.                                         |
| `Cannot find module '@tap/shared'` or `'@tap/ledger'`   | Packages weren't built. Run `pnpm build:packages`.                                                                              |
| `EADDRINUSE :::4000`                                    | Something else uses the port. Stop it (`lsof -i :4000`) or set `PORT`.                                                          |
| Balance shown but upgrade says "Not enough coins"       | Should not happen, since `spend` flushes pending taps first. If it does, check the API log for `tap flush failed`.              |
| Taps counted lower than tapped                          | The token bucket dropped them. Raise `TAP_MAX_PER_SEC` or `TAP_BURST_SEC` for testing.                                          |
| `401 Invalid initData` inside Telegram                  | `BOT_TOKEN` doesn't match the bot that opened the Mini App.                                                                     |
