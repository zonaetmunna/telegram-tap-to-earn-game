# Tap-to-Earn Game — Full App Spec

> **Type:** Telegram Mini App clicker game (Notcoin / Hamster-style) · **Coins:** off-chain `$TAP` points (→ on-chain Jetton in B3) · **UI:** Game Mini App + Admin panel

This is the single source of truth for the **full application** — we build the complete, polished game, not a cut-down MVP. The only hard boundary is on-chain crypto, which is a separate roadmap project (see [Beyond B2](#12-beyond-b2)). Project **B2** of the [Telegram Mastery roadmap](../../telegram-mastery/telegram-mastery.md#project-b2--tap-to-earn-game).

---

## 1. System overview

Three apps + one shared package, in a pnpm monorepo (same shape as `ecommerce-tg-bot`):

| App               | Stack                                                                              | Who uses it                                        |
| ----------------- | ---------------------------------------------------------------------------------- | -------------------------------------------------- |
| `apps/miniapp`    | React 19 + Vite + Tailwind v4 + shadcn/ui + `@telegram-apps/sdk-react`             | **Players** — tap & play inside Telegram           |
| `apps/admin`      | React 19 + Vite + Tailwind v4 + shadcn/ui + TanStack Query                         | **Owner/staff** — tune economy, manage users/tasks |
| `apps/api`        | Node + Express + TypeScript + MongoDB (Mongoose) + Redis + grammY (in-process bot) | Backend + game engine for both frontends           |
| `packages/shared` | TypeScript + Zod                                                                   | Shared types & validation (one source of truth)    |

```text
Player ──► Telegram Bot (/start, deep-link ref) ──► "Play" WebApp button ──► Game Mini App
                                                                                │
                                                                                ▼
Mini App / Admin ─────────────► REST API (Express) ─────────► MongoDB   (durable state)
                                       │                └────► Redis     (leaderboard, rate-limit)
                                       ├─ verifies Telegram initData (player auth)
                                       ├─ runs the SERVER-AUTHORITATIVE game engine
                                       └─ bot DMs players (rewards, broadcasts)
```

Ports: API `4000` · miniapp `5173` · admin `5174`.

---

## 2. The game model (the important part)

A player earns **`$TAP` coins** by tapping. Tapping is limited by **energy**. Everything below is stored **per user, server-side**.

- **Tap:** each tap earns `coinsPerTap` and costs `1` energy.
- **Energy:** `energy` (current) up to `maxEnergy` (cap). It **regenerates** at `regenPerSec` while you're away.
- **Balance:** `balance` (spendable) and `totalEarned` (lifetime, used for ranking).
- **Upgrades** (spend coins to boost, each has levels with rising cost):
  - **Multitap** → increases `coinsPerTap`
  - **Energy Limit** → increases `maxEnergy`
  - **Recharge Speed** → increases `regenPerSec`
  - **Auto-Farm** → earns coins passively while offline (up to a capped duration)
- **Offline earnings:** on next open, the server credits regenerated energy + auto-farm coins for the elapsed time (capped).
- **Referrals:** invite friends via a deep link → both get a bonus; referrer optionally earns a % of referees' earnings.
- **Daily reward:** a login streak reward (day 1…N), resets if a day is missed.
- **Tasks / quests:** admin-defined goals (join a channel, invite N friends, reach a balance) → reward coins.
- **Leaderboard:** global (and weekly) ranking by `totalEarned`, updated in real time.

---

## 3. Server-authoritative engine & anti-cheat (critical)

**The client is never trusted.** The browser only sends _intent_ ("the user tapped N times"); the server decides what actually happened. This is the core skill of B2.

**Tap flow (batched):**

1. The Mini App shows taps instantly for feel, and buffers them.
2. Every ~1–2s it sends `POST /game/tap { taps: N }` (never sends coins/balance).
3. Server recomputes current energy from timestamps:
   `energyNow = min(maxEnergy, energy + (now − lastEnergyAt) × regenPerSec)`
4. `applied = min(N, floor(energyNow))` → `balance += applied × coinsPerTap`, `energy = energyNow − applied`, `lastEnergyAt = now`.
5. Excess taps beyond available energy are **dropped** (can't tap without energy).

**Guards:**

- **Rate limit** per user (Redis) — cap requests/sec and taps/request to a plausible max.
- **Bounds check** — reject absurd `N` (e.g. > `maxEnergy`).
- All economy math (upgrade costs, rewards, offline earnings) is computed **server-side** from config; requests only name _which_ action.
- Upgrade purchase is transactional: verify cost ≤ balance, deduct, apply level — atomically.

---

## 4. Economy / tokenomics (off-chain in B2)

- Coins are **off-chain points** stored in MongoDB. No blockchain in B2.
- **Sources:** taps, auto-farm, daily rewards, referrals, tasks.
- **Sinks:** upgrades (multitap, energy, recharge, auto-farm) with per-level rising cost.
- All base values live in a single **GameConfig** document, editable in the Admin panel (so you can balance the economy without a redeploy).
- **B3 hook:** `totalEarned` / `balance` becomes the basis for the future **on-chain `$TAP` Jetton claim** (roadmap B3). We store a `claimable`/`claimed` split now so B3 can settle it later.

---

## 5. Feature list (full scope)

### 5.1 🎮 Game Mini App (`apps/miniapp`)

- [ ] **Auto-login** via Telegram `initData` → JWT (no password)
- [ ] **Tap screen**: big tappable coin, balance, energy bar, coins-per-tap, floating "+N" on tap, haptics
- [ ] Instant local feedback + **batched sync** to the server
- [ ] **Boosts screen**: buy Multitap / Energy Limit / Recharge / Auto-Farm; show level, cost, effect
- [ ] **Offline-earnings** modal on open ("You earned X while away")
- [ ] **Friends/Referrals**: invite link, referral list, bonus earned
- [ ] **Tasks/Earn**: list tasks, complete, claim reward
- [ ] **Leaderboard**: top players + your rank (global + weekly)
- [ ] **Daily reward**: claim + streak display
- [ ] Follows Telegram theme (light/dark), safe areas, responsive

### 5.2 🖥️ Admin panel (`apps/admin`)

- [ ] **Login** (email + password → JWT)
- [ ] **Dashboard**: users, DAU, coins in circulation, taps/day, top referrers
- [ ] **Users**: list/search, view detail, ban/unban, adjust balance
- [ ] **Economy config**: base coins/tap, base energy, regen, referral %, upgrade level tables
- [ ] **Tasks/Quests**: CRUD (title, type, target, reward, active)
- [ ] **Daily rewards**: edit the streak reward table
- [ ] **Leaderboard**: view global/weekly
- [ ] **Broadcast**: compose → send to all players via the bot

### 5.3 ⚙️ Backend API + bot (`apps/api`)

- [ ] **Auth**: `POST /auth/telegram` (verify initData HMAC → JWT), `POST /auth/admin/login`
- [ ] Middleware: `telegramAuth`, `adminAuth`, Zod validation, rate-limit, error handler
- [ ] **Game**: `GET /game/state`, `POST /game/tap`, `POST /game/upgrade`, `POST /game/claim-daily`, `POST /game/claim-offline`
- [ ] **Referrals**: capture on join, `GET /referrals`
- [ ] **Tasks**: `GET /tasks`, `POST /tasks/:id/claim`
- [ ] **Leaderboard**: `GET /leaderboard` (Redis sorted set, global + weekly)
- [ ] **Admin**: users, config, tasks, daily rewards, broadcast endpoints
- [ ] **Bot** (grammY, in-process): `/start` w/ deep-link ref capture, "🎮 Play" WebApp button, notifications, broadcast sender
- [ ] **Seed script**: demo admin + default GameConfig + sample tasks

---

## 6. Data model (see `packages/shared`)

- **User**: `telegramId`, `username`, `firstName`, `lastName`, `photoUrl`, `balance`, `totalEarned`, `claimable`, `energy`, `lastEnergyAt`, `levels { multitap, energyLimit, recharge, autoFarm }`, `autoFarmLastAt`, `referredBy`, `referralCount`, `dailyStreak`, `lastDailyAt`, `isBanned`, `createdAt`, `lastSeenAt`
- **AdminUser**: `email`, `passwordHash`, `name`, `role` (`superadmin` | `admin`)
- **GameConfig** (single doc): `baseCoinsPerTap`, `baseMaxEnergy`, `baseRegenPerSec`, `referralBonus`, `referralPercent`, `autoFarmCapHours`, `upgrades { multitap[], energyLimit[], recharge[], autoFarm[] }` (each = array of `{ level, cost, value }`), `dailyRewards[]`
- **Task**: `title`, `type` (`link` | `invite` | `balance`), `target`, `reward`, `icon`, `isActive`, `sortOrder`
- **UserTask**: `userId`, `taskId`, `status` (`pending` | `done` | `claimed`), `claimedAt`
- **ReferralEvent**: `referrerId`, `refereeId`, `bonus`, `createdAt`
- **Redis**: `lb:global` & `lb:weekly:<week>` (sorted sets by `totalEarned`) · `rl:tap:<userId>` (rate-limit)

---

## 7. Leaderboard (Redis)

- On any `totalEarned` change: `ZADD lb:global <totalEarned> <userId>` (and the weekly key).
- Rank: `ZREVRANK`; top N: `ZREVRANGE … WITHSCORES`; count: `ZCARD`.
- Weekly key rotates by ISO week; global is all-time. Real-time, no scans.

---

## 8. Build phases

| Phase                     | Goal                                                            | Deliverable                      |
| ------------------------- | --------------------------------------------------------------- | -------------------------------- |
| **0. Foundation**         | Monorepo + shared types + app skeletons that install & run      | scaffold (this step next)        |
| **1. Auth + state**       | initData→JWT, `GET /game/state`, User model, seed config        | player logs in, sees empty state |
| **2. Tap loop**           | Tap screen + batched `POST /game/tap` + energy engine           | tapping earns coins server-side  |
| **3. Upgrades + offline** | Boosts screen + `POST /game/upgrade` + offline earnings         | full core economy                |
| **4. Social**             | Referrals, daily rewards, tasks                                 | retention loops work             |
| **5. Leaderboard**        | Redis sorted sets + UI                                          | live global/weekly ranks         |
| **6. Admin**              | Login, dashboard, users, economy config, tasks, broadcast       | game is operable/tunable         |
| **7. Polish + deploy**    | Theme, sound, haptics, animations, anti-cheat hardening, deploy | shippable full app               |

---

## 9. API surface (summary)

```text
POST /auth/telegram            initData  -> JWT
POST /auth/admin/login         email/pw  -> JWT
GET  /game/state               balance, energy, levels, config
POST /game/tap                 { taps }  -> new balance/energy (server-computed)
POST /game/upgrade             { key }   -> deduct cost, apply level
POST /game/claim-daily         -> streak reward
POST /game/claim-offline       -> auto-farm/offline coins
GET  /referrals                list + totals
GET  /tasks                    list (with per-user status)
POST /tasks/:id/claim          reward
GET  /leaderboard?scope=global|weekly   top N + my rank
# admin: /admin/users, /admin/config, /admin/tasks, /admin/daily, /admin/broadcast
```

---

## 10. Tech stack

- **Frontends:** React 19 · Vite · TypeScript · Tailwind v4 · shadcn/ui · `@telegram-apps/sdk-react` · Zustand (client state) · TanStack Query (server state)
- **Backend:** Node · Express · TypeScript · Mongoose (MongoDB) · ioredis (Redis) · grammY (in-process bot) · Zod · JWT
- **Shared:** `@b2/shared` — Zod schemas + inferred TS types
- **Infra (later):** Vercel (frontends) · Render (API+bot) · MongoDB Atlas · Upstash Redis

---

## 11. Env / secrets (you provide)

- `BOT_TOKEN` — from **@BotFather** (also verifies Mini App initData)
- Bot username + Mini App URL registered in BotFather
- `MONGODB_URI` — local Mongo or MongoDB Atlas
- `REDIS_URL` — local Redis or Upstash
- `JWT_SECRET`, `ADMIN_EMAIL` / `ADMIN_PASSWORD` (seed)
- `MINIAPP_URL` — public HTTPS URL of the game (for the bot's "Play" button)

---

## 12. Beyond B2

Live TON `$TAP` Jetton + **on-chain claim** of `claimable` (roadmap **B3**) · TON Connect wallet · seasons/leagues · clans/teams · NFT skins · anti-fraud/device fingerprinting · A/B economy tuning · localization · push campaigns.
