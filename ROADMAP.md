# Roadmap

Each phase ends with a milestone report and an approval gate.

## Phase 0 — Foundations ✅ (awaiting approval)
- [x] Inspect repository (empty `jot.os`; `skidoodle` untouched)
- [x] BIBLE, ARCHITECTURE, ECONOMY, DECISIONS, ROADMAP, CHANGELOG, ASSET_MANIFEST, CLAUDE.md
- [x] Proposed Postgres schema (`docs/schema-draft.sql`) and threat model
- [ ] **Approval:** starting capital, reset time, tick cadence, execution params, fame formula, valuation, auth, hosting (DECISIONS P-001…P-018)

## Phase 1 — Local vertical slice ✅ (awaiting review)
- [x] JotOS shell: splash, title, onboarding, home (widgets, grid, dock, folder), status bar, notification center, banners, app switcher, back/home/recents, deep links, wallpapers, text scale, reduced motion
- [x] App registry with lazy loading and permissions metadata
- [x] Seeded market (12 companies), news timeline, dividends, circuit breakers
- [x] Robin U, Bank of Jottonia, Jottonia Times, Jotazon (20 goods), Rich List, Citizen ID
- [x] Ledger, valuation, fame, achievements, weekly rollover + archive
- [x] Demo rivals (labelled), local persistence & offline catch-up
- [x] Project website + dev notes + play portal
- [x] 54 unit/integration tests, E2E smoke with screenshots, balance harness
- [ ] Creative-director playtest & feedback

## Phase 2 — Online Republic ✅ (awaiting review)
- [x] Supabase free tier (project `tiny-mana-jams`, private `jotos` schema) — single environment for now
- [x] Migrations in `supabase/migrations/`; tables locked (RLS, no grants); all access via `jotos_*` functions
- [x] Market worker Edge Function (`jotos-tick`) every minute via pg_cron; optimistic concurrency + unique job keys; bounded catch-up
- [x] Transactional RPCs: place_order, buy_item, sell_item, toggle_equip, register, profile, read/notifications; idempotency keys
- [x] Magic-link sign-in; offline demo kept
- [x] Season rollover with hard cutoff guard, archive, trophies, cash destruction, lazy new-season accounts
- [x] Tests: worker parity with engine, SQL two-account scenario, rollover/dividend/news in rolled-back transactions, online two-citizen browser E2E
- [ ] Separate staging/production projects (blocked by free-tier project limit)
- [ ] Realtime push instead of polling; concurrency load test; DST rollover with orders in flight against the live worker

## Phase 3 — Balance, leagues & hardening (in progress)
- [x] 24 companies (IPO mechanism for new listings), 40 goods — toward 50 / 100
- [x] Balance pass (economy 0.2.0) with 120-season report
- [x] Friend leagues (invite codes & links)
- [x] Price alerts and 24 h season reminder
- [x] Server rate limits on orders and purchases
- [x] Sunday reset as an event: recap screen, weekly honours + Times story, daily market brief
- [x] Monthly rounds (12/year), Top 100 All-Time BallerJottonians, automated wipe notices in the Times
- [x] Reliability pass: health check, nightly backups, watchdog, reset rehearsal, load test
- [x] Retention pack: divisions, rank alerts, public Citizen IDs
- [x] Friends Beta basics: passcode sign-in, in-game feedback, beta notices
- [x] **Market expansion:** 11 real-market sectors with industries; 1,000 → 2,000 listed companies (tiered simulation within free-tier limits); fundamentals (revenue, EPS, P/E, debt, dividends); Robin U screener & sector indices
- [x] Limit and stop-loss orders
- [x] **Player-founded companies & IPOs:** incorporate for a fee, issue shares, set dividend policy; companies can fail; reset each round
- [ ] 50 companies, 100 goods; balance across thousands of seasons
- [ ] Optional web push with explicit opt-in
- [ ] Limit orders (if approved); depreciation/condition (if approved)
- [ ] Accessibility audit on mobile Safari/Chrome; performance budget; moderation plan
- [ ] Approval before any public deployment

## Phase 4 — The wider Republic
Classic-Jottonia sandbox systems (from the creative director's research brief, 2026-11-30 — mechanics only, nothing copied):
- High-ticket assets & player auctions: Jotbnb (property), Jot Motors, Marina (yachts), Jotheby's (escrowed auctions)
- Player press releases & rumours that move sentiment (labelled, rate-limited, moderated), Jotter/Jotstagram feeds
- Banking: system loans; player-to-player lending with interest caps and anti-abuse guardrails (no "loan-shark" exploits)
- City Hall: parties, elections each round, player-set capital-gains/corporate tax within bounds, fines/court for manipulation or sabotage
Jotheby's (auctions, escrow), Jot Motors, Jotbnb/Marina, Jotter/Jotstagram/Messages (after moderation), optional Las Jegas (age/jurisdiction review). 3D world & character creator are a separate project.
