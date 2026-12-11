# Tap-to-Earn — Telegram Mini App Game

A tap-to-earn clicker game (Notcoin / Hamster Kombat style) that runs as a Telegram Mini App. The server owns all game state, so coins, energy, and rewards cannot be forged from the client.

![CI](https://github.com/zonaetmunna/b2-tap-to-earn/actions/workflows/ci.yml/badge.svg)

## What it does

- **Core tap loop** — tap a coin to earn, limited by energy that regenerates over time. Upgrades (Multitap, Energy Limit, Recharge, Auto-Farm) are bought with coins, and Auto-Farm pays offline earnings when the player returns.
- **Retention features** — daily streak rewards, a daily lucky spin, tasks, referrals via bot deep links, clans (squads) with their own leaderboard, and a seasonal battle pass with free and premium tracks.
- **Leaderboards** — global and weekly rankings stored in Redis sorted sets, with a MongoDB fallback when Redis is not configured.
- **Monetization** — in-app store paid with **Telegram Stars** (energy refills, coin packs, premium battle pass) and rewarded ads through Adsgram, with daily caps and cooldowns.
- **Token preview** — players can save a TON wallet address and see their claimable `$TAP` balance (off-chain for now; the on-chain claim is scaffolded).
- **Admin panel** — dashboard and analytics, user management (ban, adjust), live economy config editor, battle pass editor, task CRUD, leaderboard view, and broadcasts.

## Architecture

```mermaid
flowchart LR
  P[Player in Telegram] -->|/start| BOT[grammY bot]
  BOT -->|Play button| MA[Mini App<br/>React 19 + Vite]
  MA -->|batched taps, REST + JWT| API[Express API<br/>game engine]
  AD[Admin panel] -->|REST + JWT| API
  API --- BOT
  BOT -->|Stars invoices + payments| TG[Telegram Bot API]
  API --> DB[(MongoDB)]
  API --> R[(Redis<br/>leaderboards)]
  SH[packages/shared<br/>Zod schemas + game math] -.-> MA
  SH -.-> API
```

The bot runs **inside the API process**: webhook mode in production, long polling in development.

## Tech stack

| Area | Tech |
| --- | --- |
| Mini App | React 19, Vite, TypeScript, Tailwind CSS v4, shadcn/ui, `@telegram-apps/sdk-react`, Zustand |
| Admin panel | React 19, Vite, TypeScript, Tailwind CSS v4, shadcn/ui, TanStack Query |
| API | Node.js 22, Express 5, TypeScript, Mongoose (MongoDB), ioredis, Zod, JWT |
| Bot & payments | grammY, Telegram Stars (`XTR` invoices) |
| Ads | Adsgram rewarded ads (simulated in dev when no block ID is set) |
| Shared | `@tap/shared` — Zod schemas, types, and pure game-math functions |
| Tooling | pnpm workspaces, oxlint, GitHub Actions, Render, Vercel |

## Key engineering decisions

- **Server-authoritative game state.** The client only sends a tap count. The API recomputes energy from timestamps, applies only as many taps as energy allows, and credits coins itself (`apps/api/src/modules/game/game.service.ts`). Upgrade costs, daily rewards, spins, and ad rewards are all validated on the server.
- **Optimistic UI with batched sync.** The Mini App updates the counter instantly and syncs taps to the API every 1.5 s, so the game feels fast without one request per tap.
- **Layered anti-cheat.** Tap requests are capped by schema and rate-limited per user (20 requests/second). Referral bonuses are refused for same-IP self-referrals and for IPs with too many signups in 24 hours, and suspicious accounts are flagged for admin review.
- **Shared game math.** Energy regen, offline earnings, and daily-streak logic live in `packages/shared` as pure functions, so client previews and server results use the same formulas.
- **Redis is optional.** Leaderboards use Redis sorted sets (`ZADD` / `ZREVRANGE` / `ZREVRANK`) when `REDIS_URL` is set, and fall back to MongoDB queries otherwise, so the project runs on a single free instance.
- **Telegram `initData` is verified** with HMAC-SHA256 against the bot token before a JWT is issued. A dev-only identity is accepted outside production for browser testing.

## Project structure

```text
apps/
  api/        Express API + in-process grammY bot
    src/modules/   game, leaderboard, referral, task, clan, battlepass,
                   store, ads, token, fraud, analytics, admin, bot, auth
    src/infra/     MongoDB and Redis clients
  miniapp/    Game Mini App (Tap, Boost, Earn, Friends, Rank tabs + store, clans, battle pass, spin, token)
  admin/      Admin panel (dashboard, users, economy config, tasks, battle pass, broadcast, analytics)
packages/
  shared/     @tap/shared — schemas, types, game formulas
docs/         SPEC, BUSINESS, development and deployment guides
render.yaml   Render blueprint for the backend
```

## Getting started

**Prerequisites:** Node.js 22 (see `.node-version`), pnpm, MongoDB. Redis and a bot token are optional for local play.

```bash
pnpm install
pnpm build:shared                         # build @tap/shared once (apps import it)
cp apps/api/.env.example apps/api/.env
cp apps/miniapp/.env.example apps/miniapp/.env
pnpm seed                                 # admin user, default economy config, sample tasks
pnpm dev                                  # api :4000, miniapp :5173, admin :5174
# or: pnpm dev:api | pnpm dev:miniapp | pnpm dev:admin
```

### Environment variables

`apps/api/.env`:

| Variable | Description |
| --- | --- |
| `NODE_ENV`, `PORT` | Mode and server port |
| `MONGODB_URI` | MongoDB connection string |
| `REDIS_URL` | Redis / Upstash URL; leave empty to use the MongoDB fallback |
| `JWT_SECRET` | Secret for player and admin tokens |
| `BOT_TOKEN` | Telegram bot token; leave empty to disable the bot |
| `BOT_USERNAME` | Bot username (no `@`), used for referral links |
| `MINIAPP_URL` | Public Mini App URL for the bot's Play button |
| `CORS_ORIGINS` | Comma-separated allowed origins (or `*`) |
| `PUBLIC_URL`, `WEBHOOK_SECRET` | Webhook base URL and secret (optional; on Render, `RENDER_EXTERNAL_URL` is used) |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Admin login credentials |

`apps/miniapp/.env`: `VITE_API_URL` (API base URL) and `VITE_ADSGRAM_BLOCK_ID` (optional; empty simulates ads).
The admin panel reads `VITE_API_URL` and defaults to `http://localhost:4000`.

### Checks

```bash
pnpm typecheck    # type-check all packages
pnpm -r build     # build all packages (same as CI)
```

## Deployment

- **Backend (API + bot):** Render web service from [`render.yaml`](render.yaml), health check at `/health`. In production the bot registers a webhook at `/telegram/webhook`.
- **Frontends:** Mini App and admin panel on Vercel (each app has a `vercel.json`), deployed by [`.github/workflows/deploy-frontends.yml`](.github/workflows/deploy-frontends.yml).
- **Data:** MongoDB Atlas; Upstash Redis optional.
- **CI:** [`.github/workflows/ci.yml`](.github/workflows/ci.yml) builds the shared package, then type-checks and builds all apps on every push and pull request to `main`.

Details: [`docs/development.md`](docs/development.md), [`docs/deploy.md`](docs/deploy.md), [`docs/SPEC.md`](docs/SPEC.md).

---

Built by Md. Zonaet Hossain Munna — [LinkedIn](https://www.linkedin.com/in/md-zonaet-hossain-munna-22b909216/)
