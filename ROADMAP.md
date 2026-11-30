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

## Phase 2 — Online Republic (not started; needs approval & budget)
- [ ] Provision Supabase dev/staging/prod (approval required)
- [ ] Migrations from `docs/schema-draft.sql`, generated types, RLS policies
- [ ] Market worker (60 s ticks) with unique job keys; realtime latest-tick channel
- [ ] Transactional RPCs: place_order, buy_item, sell_item; idempotency
- [ ] Magic-link auth; guest tutorial stays local
- [ ] Season rollover job + archive; accelerated test clock
- [ ] Integration tests: two accounts in one market, concurrency, cross-account access, worker downtime, DST rollover with orders in flight

## Phase 3 — Balance, leagues & hardening
- [ ] 50 companies, 100 goods; balance across thousands of seasons
- [ ] Friend leagues (invite codes), notifications (price alerts, earnings, season end), optional web push with opt-in
- [ ] Limit orders (if approved); depreciation/condition (if approved)
- [ ] Accessibility audit on mobile Safari/Chrome; performance budget; moderation plan
- [ ] Approval before any public deployment

## Phase 4 — The wider Republic
Jotheby's (auctions, escrow), Jot Motors, Jotbnb/Marina, Jotter/Jotstagram/Messages (after moderation), optional Las Jegas (age/jurisdiction review). 3D world & character creator are a separate project.
