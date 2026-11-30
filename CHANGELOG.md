# Changelog

## [0.1.0] — 2026-11-30 — Phase 0 + Phase 1 local vertical slice
### Added
- Design documentation: BIBLE, ARCHITECTURE, ECONOMY, DECISIONS, ROADMAP, ASSET_MANIFEST, CLAUDE.md, proposed schema.
- Pure deterministic engine (`src/engine`): seeded market with regimes, sector/macro factors, scheduled earnings, events, rumors, dividends, circuit breakers; news generation; double-entry ledger with reconciliation; market-order execution with spread/slippage/fees/idempotency/stale-quote rejection; Jotazon store with fame; valuation; DST-safe Sunday seasons with idempotent rollover and archive; achievements; demo rivals.
- JotOS shell and six MVP apps (Robin U, Bank of Jottonia, Jottonia Times, Jotazon, Rich List, Citizen ID).
- Project website with features, roadmap, dev notes (Markdown in `devlog/`), gallery, FAQ and play portal.
- Tests: 54 Vitest tests; Playwright E2E smoke (15 steps) with screenshots; balance report script.
- Supplied concept art (splash Orbit/Emerald, Jottonia panorama, title concept) converted to WebP.
