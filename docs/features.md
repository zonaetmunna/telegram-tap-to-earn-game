# Features

| Feature                                                                  | Status  | Where in code                                                                |
| ------------------------------------------------------------------------ | ------- | ---------------------------------------------------------------------------- |
| Telegram login (initData to JWT), dev login outside Telegram             | done    | `apps/api/src/modules/auth`, `apps/api/src/common/init-data.ts`              |
| Tap batches with Redis token bucket and energy, Redis request rate limit | done    | `apps/api/src/modules/tap`, `apps/miniapp/src/shared/store/tap-sync.ts`      |
| Coin ledger (double-entry, idempotent)                                   | done    | `packages/ledger`, `apps/api/src/modules/wallet`                             |
| Flush pending taps into the ledger                                       | done    | `apps/api/src/modules/tap/tap-flush.service.ts`                              |
| Upgrades (multitap, energy limit, recharge, auto-farm)                   | done    | `apps/api/src/modules/game`, `packages/shared/src/engine.ts`                 |
| Offline auto-farm earnings                                               | done    | `apps/api/src/modules/game/game.service.ts`                                  |
| Daily streak reward, daily spin                                          | done    | `apps/api/src/modules/game/game.service.ts`                                  |
| Global and weekly leaderboard (Redis sorted sets)                        | done    | `apps/api/src/modules/leaderboard`, `apps/miniapp/src/features/leaderboard`  |
| Tasks (link, invite, balance), sponsored tasks                           | done    | `apps/api/src/modules/task`                                                  |
| Referrals with anti-abuse checks                                         | done    | `apps/api/src/modules/referral`, `apps/api/src/modules/fraud`                |
| Clans (squads)                                                           | done    | `apps/api/src/modules/clan`                                                  |
| Battle pass (free and premium tracks)                                    | done    | `apps/api/src/modules/battlepass`                                            |
| Rewarded ads                                                             | done    | `apps/api/src/modules/ads`                                                   |
| Telegram Stars store                                                     | done    | `apps/api/src/modules/store`, `apps/api/src/modules/bot/bot.ts`              |
| Re-engagement DMs (energy full, daily ready)                             | done    | `apps/api/src/modules/notifications`                                         |
| Admin panel (users, config, tasks, broadcast, analytics)                 | done    | `apps/admin`, `apps/api/src/modules/admin`                                   |
| $TAP token claim                                                         | partial | `apps/api/src/modules/token` (placeholder tx hash, no on-chain transfer yet) |
| Rebuild leaderboards from the ledger after a Redis loss                  | planned | would read `ledger_entries` by period and `ZADD` the totals                  |
| Move existing Mongo balances into the ledger                             | planned | one-off script crediting each user with key `migration:<telegramId>`         |
| docker-compose for MongoDB, PostgreSQL and Redis                         | done    | `docker-compose.yml`, `docker/`                                              |
| Cache player stats in Redis so tap batches skip MongoDB                  | planned | `apps/api/src/modules/tap`                                                   |
