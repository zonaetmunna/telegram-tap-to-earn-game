# Deployment

Free-tier friendly: **frontends → Vercel**, **backend (API + bot) → Render**, **database → MongoDB Atlas**, **ledger → Render Postgres**, **Redis → Upstash**.

## 1. Database

- Create a free **MongoDB Atlas** cluster → get the `MONGODB_URI`.
- Create a free **Upstash Redis** → get `REDIS_URL` (required: taps, energy and the leaderboard live there).
- The Render blueprint creates the `tap-ledger` Postgres database and wires `DATABASE_URL`; migrations run on each start.

## 2. Backend → Render

The repo has a [`render.yaml`](../render.yaml) blueprint.

1. Push the repo to GitHub.
2. Render → **New → Blueprint** → pick the repo. It creates the `tap-api` web service.
3. Set the `sync: false` env vars: `MONGODB_URI`, `BOT_TOKEN`, `BOT_USERNAME`, `MINIAPP_URL`, `CORS_ORIGINS`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and `REDIS_URL`. (`JWT_SECRET` is generated.)
4. After first deploy, run the seed once (Render Shell): `pnpm --filter @tap/api seed`.

Health check: `GET /health`.

## 3. Frontends → Vercel

Two Vercel projects, both from the same repo (each has its own `vercel.json`):

| Project | Root directory | Env |
| --- | --- | --- |
| miniapp | `apps/miniapp` | `VITE_API_URL` = your Render API URL |
| admin | `apps/admin` | `VITE_API_URL` = your Render API URL |

Set **Root Directory** to the app folder in each Vercel project; the bundled `vercel.json` builds `@tap/shared` first and adds the SPA rewrite.

## 4. Wire it together

- Render `MINIAPP_URL` = the miniapp's Vercel URL (used by the bot's **Play** button).
- Render `CORS_ORIGINS` = both Vercel URLs (comma-separated).
- **BotFather**: set the Mini App URL (`/newapp` or Menu Button) to the miniapp's Vercel URL, and `BOT_USERNAME` in Render to your bot's username.

## 5. Bot webhook (production)

Locally the bot uses long polling. In production behind HTTPS, switch to a webhook
(`bot.api.setWebhook(<render-url>/telegram/webhook)`) so it scales and idles for free — this is
the P1-style stretch and the natural next hardening step.

> **B3 preview:** the `claimable` balance is already tracked per user, ready to settle into an
> on-chain **$TAP Jetton** in the blockchain track.
