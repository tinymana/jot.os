# JotOS — Architecture

> Status: Phase 1 (offline demo) and Phase 2 (online, Supabase free tier) implemented.

## 1. Repository layout
```
index.html               Project website (features, roadmap, dev notes, play portal)
play/index.html          The game (JotOS)
devlog/*.md              Dev notes → rendered on the website
public/art/              Supplied concept art (webp) + favicon
src/engine/              PURE simulation package — no React, DOM, Date.now or Math.random
  money.ts rng.ts config.ts companies.ts catalog.ts types.ts
  market.ts news.ts ledger.ts execution.ts store.ts valuation.ts
  season.ts rivals.ts achievements.ts game.ts index.ts
  __tests__/             Vitest unit/integration tests
src/sim/strategies.ts    Balance harness (reference strategies)
src/os/                  JotOS shell: GameProvider, hash router, app registry, shell, splash, title, onboarding
src/apps/                Robin U, Bank, Times, Jotazon, Rich List, Citizen ID (lazy-loaded)
src/ui/                  Icons, Avatar, ItemArt, LineChart, shared components
src/site/                Website (React) + safe Markdown renderer
scripts/balance.ts       Economy report over N seasons
scripts/e2e-smoke.mjs    Playwright end-to-end loop + screenshots
docs/schema-draft.sql    Proposed Postgres schema for Phase 2 (NOT a migration)
```

## 2. Engine (the authoritative core)
- **Pure & deterministic.** Every function takes explicit time (`now`/`at`) and a seed. Randomness is counter-based (`hash(seed, stream, tick, key)`), so results don't depend on call order. A test enforces no UI/DOM/clock imports in `src/engine`.
- **State:** one serialisable `GameState` (market, news, season, player, ledger, rivals, archive, notifications, idempotency cache).
- **Mutation model:** engine functions mutate a working state inside a single "transaction" (one call). The UI layer bumps a version counter to re-render; the server will wrap each call in a DB transaction.
- **Entry points:** `createGame`, `advance(state, now)` (ticks + rollovers + offline catch-up), `registerCitizen`, `placeOrder`, `purchaseItem`, `resellItem`, `markArticleRead`, `toggleWatch`, `rolloverSeason`, `leaderboard`, `reconcile`.
- The same engine code is intended to run in a Phase 2 worker / server functions unchanged.

## 3. Client (Phase 1 local demo)
- **React 18 + Vite**, no runtime dependencies beyond React. Two Vite pages: `/` (site) and `/play/` (game).
- `GameProvider` owns the state ref, runs `advance()` every second, persists to `localStorage` (debounced; wrapped in try/catch — play continues in memory if storage is blocked).
- **Routing:** hash routes for deep links, e.g. `#/app/robinu/stock/PXVT`, `#/app/times/article/<id>`, `#/app/richlist/archive`. Back = in-app history, falling back to the parent route.
- **App registry** (`src/os/registry.tsx`): stable id, name, icon, tile, permissions, availability (`mvp`/`later`), dock flag, lazy component. All apps read the one shared state; none keeps a balance.
- **App lifecycle:** the 4 most recent apps stay mounted (hidden) so state/scroll survive switching; the home screen is `inert` + `aria-hidden` behind apps.
- **Accessibility:** semantic buttons, labelled regions, dialogs with focus handling & Escape, `role=switch` toggles, chart summaries as `aria-label`, text scale (0.9–1.3), reduced motion (system/on/off), safe-area insets, high-contrast palettes.
- **Charts:** dependency-free SVG line chart with pointer scrubbing; only persisted simulation data.

## 4. Phase 2 — online Republic (implemented)

**Where:** Supabase project `tiny-mana-jams` (free tier, shared with other Tiny Mana games), private schema `jotos`.
Migrations live in `supabase/migrations/` and are the source of truth.

```
GitHub Pages (static)          Supabase
  /play/  ── magic link ──►   Auth (PKCE)
     │  rpc jotos_snapshot (public, 5 s poll)       ┌───────────────────────────┐
     │  rpc jotos_me / place_order / buy_item … ──► │ public.jotos_* SECURITY   │
     │                                              │ DEFINER functions         │──► jotos.* tables (RLS on,
     │                                              └───────────────────────────┘     no grants, no policies)
     │                                    pg_cron (every minute) ─ pg_net ─► Edge Function `jotos-tick`
     │                                                                        └ src/server/worker.ts + src/engine
     │                                                                          rpc jotos_worker_load / _apply (tick secret)
```
- **Authority:** citizens can only call `jotos_*` functions. Each validates `auth.uid()`, locks the season account row, checks the idempotency key, reads the server quote for the current tick (`expected_tick` must match), and posts a balanced ledger transaction — one DB transaction.
- **Market:** the worker loads the world (including hidden state and the secret seed), applies last tick's net order flow as bounded impact, runs `stepMarket` for every due tick (≤240 per run), and writes quotes, ticks, candles, news, dividends and equity samples in one `jotos_worker_apply` call guarded by `fromTick` (optimistic concurrency) and a unique `tick:<n>` job key.
- **Secrets:** the seed and tick secret live in `jotos.secrets`; the snapshot strips fundamentals, transients, queued impact and pending rumours. The publishable key in the client is public by design.
- **Seasons:** the worker stops at the cutoff and requests a rollover; `jotos.rollover` refuses before the published end time, ranks, archives, awards trophies, destroys leftover cash via `sys:season_close` and opens the next week. New-season accounts are created lazily with a fresh grant.
- **Worker deploy:** `npm run build:worker` bundles handler + engine into `supabase/functions/jotos-tick/index.ts`; the deployed entry imports that file from GitHub **pinned to a commit SHA** (redeploy to update the pin).
- **Parity:** `worker.test.ts` proves minute-by-minute stepping through the DB round trip equals a continuous engine run, and live server prices were verified identical to a local run with the same seed (the seed was then rotated).

## 4b. Original Phase 2 proposal (kept for reference)
```
 Browser (static: GitHub Pages / Vercel)
   │  Supabase Auth (magic link) — anon key only
   │  RPC: place_order / buy_item / sell_item / read_article …   (validated, idempotent)
   │  Realtime: market_ticks (current tick only), my notifications
   ▼
 Supabase Postgres (RLS everywhere)  ◄── Market worker (Edge Function cron or small Node worker)
   ledger, positions, orders, executions,       every 60 s: lock sim job (unique key) → run engine.stepMarket
   market_ticks/candles, news, seasons…         → insert tick, candles, events, news; pay dividends
                                                Sunday cutoff: rollover job (unique key per season)
```
- **Authoritative writes only via SECURITY DEFINER RPCs** that (1) lock the season account row, (2) check the idempotency key, (3) read the *server* quote for the current tick, (4) post a balanced ledger transaction, (5) update positions, all in one DB transaction. Clients cannot insert into ledger/positions directly.
- **Scheduler safety:** `simulation_jobs(job_key unique)` — e.g. `tick:<n>`, `rollover:<season_id>` — so retries never double-tick, double-credit or double-reset. Worker downtime → next run catches up deterministically.
- **Secrets:** the market seed and service-role key live only in the worker environment. Future events are never stored where clients can read them; only realised ticks/news are published.
- **Realtime:** clients subscribe to a single "latest tick" channel and their own notifications; history is fetched as aggregated candles with pagination.
- **Environments:** dev (local Supabase via CLI) → staging → production, separate projects and keys.

### Proposed tables (see `docs/schema-draft.sql`)
profiles, seasons, season_accounts, ledger_transactions, ledger_entries, companies, market_ticks, candles, market_events, news_articles, orders, executions, positions, watchlists, catalog_items, inventory, equipped_items, fame_events, leaderboard_snapshots, achievements, player_achievements, friend_leagues, league_memberships, notification_preferences, notifications, simulation_jobs, audit_events.

## 5. Threat model (initial)
| Threat | Mitigation (now → Phase 2) |
|---|---|
| Account farming / multi-accounting to win leagues | Equal weekly restart limits payoff; Phase 2: email verification, rate limits, device/IP heuristics, no player-to-player transfers |
| Market manipulation / self-pumping | Impact < slippage + spread + fees (tested); impact cap per tick; circuit breaker; liquidity limit per order; per-account order rate limits |
| Coordinated manipulation (many accounts) | Aggregate impact capped per tick; anomaly detection on correlated orders (Phase 3) |
| Wash trading | No player-to-player market; all trades against the LP; fees make churn costly |
| Transfer abuse | JotPay disabled; no gifts or trading between players |
| Stale / forged quotes | Server quotes only; `expectedTick` check; client prices/timestamps ignored |
| Duplicate submissions / retries | Idempotency keys; unique job keys |
| Leaderboard fraud | Leaderboards computed server-side from ledger + marks; snapshots at cutoff; reconciliation checks |
| XSS | React escaping; display names sanitised; dev-note Markdown escapes HTML and whitelists link schemes |
| Injection | Parameterised RPCs only; no dynamic SQL from clients |
| Impersonation | Unique display names (Phase 2), reserved names, report tools before social features |
| Seed leakage | Seed server-only in production (local demo seed is in the browser — documented, noncompetitive) |

## 6. Performance notes
- One market tick for 12 companies is microseconds; a 14-day catch-up (~20k ticks) runs in ≈0.5 s on a laptop.
- Local save is a single JSON blob (≈ a few hundred KB, bounded by caps on news, candles, notifications, executions).
- Production bundle: game ≈ 85 KB gz JS total, apps lazy-loaded.

## 7. Testing
- `npm test` — engine unit/integration tests (determinism, bounds, order math, idempotency, stale quotes, liquidity limits, halts, self-pump loop, store/fame, ledger reconciliation, DST season boundaries, rollover idempotency & valuation, offline catch-up, purity, balance smoke).
- `npm run e2e` — Playwright: onboarding → news → trade → gold chain → fame/net worth → rich list → bank audit → notifications/switcher → reload persistence → season rollover; desktop layout; website desktop/mobile. Writes screenshots to `screenshots/`.
- `npm run balance -- <seasons>` — strategy report.
