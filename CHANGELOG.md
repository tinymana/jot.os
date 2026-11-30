# Changelog

## [0.2.2] — 2026-11-30
### Added
- **Lock screen** is the new start screen: swipe up to unlock (tap, Enter, Space or ↑ also work). Uses supplied art from `src/assets/lockscreen.(webp|png|jpg)` when present; otherwise an original CSS/SVG rendition of the scene.
- **Your own photo as wallpaper** (Citizen ID → Wallpaper → +). Resized in the browser and stored on the device only; never uploaded.
- Start-screen choice now: Lock (default), Neon, Orbit, Emerald, Off.

## [0.2.1] — 2026-11-30
### Fixed
- Splash screen was blank on GitHub Pages: art was referenced by a relative path that resolved under `/play/`. Splash images are now bundled by Vite. The browser E2E test now fails on any broken image.
### Added
- New default "Neon" start screen (supplied art); Orbit and Emerald remain selectable in Citizen ID → Boot splash.

## [0.2.0] — 2026-11-30 — Phase 2: online Republic
### Added
- Supabase backend (`supabase/migrations/`): private `jotos` schema with world, quotes, ticks, candles, news, seasons, profiles, season accounts, double-entry ledger, positions, executions, inventory, equity, notifications, archive, jobs.
- Server-authoritative RPCs: `jotos_snapshot`, `jotos_me`, `jotos_register`, `jotos_place_order`, `jotos_buy_item`, `jotos_sell_item`, `jotos_toggle_equip`, `jotos_update_profile`, `jotos_mark_read`, `jotos_mark_notifications_read`, `jotos_leaderboard`.
- Market worker (`src/server/worker.ts`, Edge Function `jotos-tick`) running the same engine every minute via pg_cron; dividends, news alerts, equity samples, weekly rollover.
- Online mode in JotOS: email magic-link sign-in, server-backed mirror state, shared Rich List with real citizens; offline demo still available.
- Tests: worker unit tests (61 total Vitest), online two-citizen Playwright E2E (`scripts/e2e-online.mjs`).
### Changed
- Apps now act through a single `actions` interface (local engine or server).
- Title screen: Become a Citizen / Sign In go online; offline demo is a secondary link.

## [0.1.0] — 2026-11-30 — Phase 0 + Phase 1 local vertical slice
### Added
- Design documentation: BIBLE, ARCHITECTURE, ECONOMY, DECISIONS, ROADMAP, ASSET_MANIFEST, CLAUDE.md, proposed schema.
- Pure deterministic engine (`src/engine`): seeded market with regimes, sector/macro factors, scheduled earnings, events, rumors, dividends, circuit breakers; news generation; double-entry ledger with reconciliation; market-order execution with spread/slippage/fees/idempotency/stale-quote rejection; Jotazon store with fame; valuation; DST-safe Sunday seasons with idempotent rollover and archive; achievements; demo rivals.
- JotOS shell and six MVP apps (Robin U, Bank of Jottonia, Jottonia Times, Jotazon, Rich List, Citizen ID).
- Project website with features, roadmap, dev notes (Markdown in `devlog/`), gallery, FAQ and play portal.
- Tests: 54 Vitest tests; Playwright E2E smoke (15 steps) with screenshots; balance report script.
- Supplied concept art (splash Orbit/Emerald, Jottonia panorama, title concept) converted to WebP.
