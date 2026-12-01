# Changelog

## [0.15.1] — 2026-12-01 — Back button fix, founding crash
### Fixed
- **Blank screen after founding a company.** Your founder shares reached your portfolio a moment before the company's first price, and net worth crashed while reading a price that didn't exist yet. Now:
  - Valuation uses the founder price until the first quote arrives.
  - The new company's page shows "Your IPO is being processed" until the next tick, then switches to the live chart.
  - Back from it goes to Robin U, not the finished form.
  - Robin U, the Times and the screener skip stocks that have no quote yet.
- **Website banner:** on wide screens the art was trimmed from the top, cutting off the Jottonia wordmark. It now trims only the skyline at the bottom, so the wordmark and the ticker strip always show.
- **Automatic crash reports.** When the safety net catches a crash (or an uncaught error), it sends the error, the screen, the version and the device to the feedback inbox as an "[auto crash report]" bug, at most once per crash per session. A second blank-screen report (tapping a Rich List rank alert) couldn't be reproduced on either the old or the new build, even with the player's own data and companies deleted mid-session. The next occurrence will report itself.
- **The safety net now covers the whole page**, including the server connection layer.
- **No more blank screens from crashes.** Every app (and the phone itself) now catches crashes and shows a "hit a snag" card with Try again, Home and Reload, instead of a blank screen.
- New unit test for valuation with a stock that has no quote yet. New live check: `scripts/repro-found.mjs`.
- **Back no longer closes an app from an inner screen.** Apps reopen where you left them (for example a stock page in Robin U). Back used to take you straight to the home screen; it now steps up inside the app first (stock → Robin U → home). This covers the on-screen Back button, Escape, and the phone's own back gesture or browser back. It applies to every app and to the app switcher.
- Browser test: new step covering both the on-screen Back and the browser back.

## [0.15.0] — 2026-12-01 — Art drop
### Art
- **51 of 56 store items** now have real art (Jotazon, Jot Motors, Marina, Jotbnb). Still drawn placeholders: studio, condo, townhouse, airship hotel.
- **App icons** for all 11 apps on the home screen and dock.
- **Company logos** for the 24 hand-made companies and **49 industry emblems** for the ~1,000 generated companies.
- **Division crests** next to the Bronze → Jottonia Elite badge on the Rich List.
- **26 wallpapers** (8 painted Jottonia scenes; clouds, emerald silk, neon wave, alpine lake; a 5-piece "Glam" set; 4 fun cartoon scenes; 5 Tiny Mana Studios scenes) selectable in Citizen ID → Appearance (new: `src/os/artWallpapers.ts` picks up anything in `src/assets/wallpapers/`).
### Added
- **Credits** in Citizen ID and on the website footer: in honour of Jahn Otto Andersen, creator of the original Jottonia.
- **The Andersen Monument**: a permanent Jottonia Times feature, "The Man Who Drew the Map" (From the Archives, on the Top page and linked from Credits). The statue stands in Founders' Square. It is an editorial tribute only: never part of market news and never moves prices. Includes the monument painting (`src/assets/feature/andersen-monument.webp`) as the story image and on the Times front-page card.
### Fixed
- Home screen: the dock no longer covers the first row of app icons on small phones. Widgets and apps now scroll in their own area above a fixed dock, fading out at its edge.

## [0.14.0] — 2026-12-01 — Jotheby's · first real art
### Art
- First commissioned art in the game: 19 medals for achievements and trophies (Rich List records, Hall of Fame, Citizen IDs and the round recap).
### Added
- **Jotheby's auctions** (online): 16 one-of-a-kind lots (catalogue 56 → 72), three on the block at a time, staggered ~8 h apart, each running 24 h; affordable lots first, grander as the round goes on. Bids must beat the last by 5%; a bid in the final five minutes extends the sale; the highest bidder who can still pay at the hammer wins; outbid notifications. Lots give big fame but resell for 50% (trophies, not investments). Never sold in stores.
- Server: `auction_lots`, `auction_bids`, `jotos_place_bid`, `jotos_auctions`, per-tick settlement and scheduling.

## [0.13.0] — 2026-12-01 — Bank loans
### Added
- **Bank of Jottonia loans:** borrow up to 50% of your net worth (up to 1.5× buying power), 0.20% interest added each market day, margin call (stocks sold, loan repaid) if assets fall below 125% of the debt. Net worth everywhere subtracts the loan; loans end with the round. Loan desk in the Bank app.
- Tunables in `config.ts`: `loanMaxLtv`, `loanInterestBpsPerDay`, `loanMarginCoverage`.

## [0.12.0] — 2026-12-01 — Jotter
### Added
- **Jotter** (online): spread a rumour about any listed stock for Ꞩ25,000 — pick one of eight pre-written rumours (no free text, nothing to moderate). It nudges the price for about an hour (bigger for small caps), and the Jottonia Times prints it as an unverified, credited "Jotter buzz" story. Limits: 3 per citizen per market day, one per stock per hour. A test proves buying first and selling at the peak can't beat the cost.
- Server: `jotos.rumors`, `jotos_post_rumor`, `jotos_jotter_feed`; the worker applies rumours as transient moves.

## [0.11.0] — 2026-12-01 — Jot Motors, Marina, Jotbnb · art pipeline
### Added
- **Three new store apps:** Jot Motors (cars), Marina (boats) and Jotbnb (property), with 16 new high-end items (catalogue 40 → 56) and each store's own look; Jotazon keeps everyday luxuries.
- **Property pays rent** every market day (Jotbnb). Rent over a full round is always less than the resale discount (enforced by a test), so property is status with a cushion, never free money. Server pays rent once per market day (`jotos.pay_rent`).
- **Art pipeline:** `docs/ART_LIST.md` lists 170 images with prompts (items, company logos, industry emblems, app icons, wallpapers, division badges, medals). Drop files into `src/assets/items|logos|apps/…` and the game uses them automatically.

## [0.10.0] — 2026-12-01 — Citizen companies
### Added
- **Player-founded companies** (online): found a company for Ꞩ250,000 (Ꞩ50,000 registration fee + 20,000 founder shares at Ꞩ10.00), pick name, ticker, sector, industry, slogan and dividend policy. It lists on the Jottonia Exchange within a minute with a Times story, and every citizen can trade it (small-cap dynamics).
- **Founder desk:** once per market day, pay Ꞩ20,000 to announce a product — a hit or a flop decided by the secret market seed (negative expected value vs. cost, so it can't be farmed). Change dividend policy any time.
- **Bankruptcy:** a citizen company at the Ꞩ1 floor is delisted, its shares become worthless and open orders are cancelled. All citizen companies close at the round reset.
- Robin U: **Citizen companies** list and **Start a company** form; "Citizen-founded by …" badge on stock pages.
- Server: `player_companies`, `company_actions`, `reserved_names` (all 2,000 universe tickers), `jotos_found_company`, `jotos_company_action`, `jotos_set_dividend`, `jotos_player_companies`; worker lists/delists companies and applies announcements.

## [0.9.0] — 2026-12-01 — Limit orders, mobile pass
### Fixed (mobile & browsers)
- Order ticket could open part-way down the screen when launched from the bottom of a stock page; it now always fills the app screen.
- Home screen no longer squashes widgets on small phones (the Friends Beta card overlapped them); the dock stays pinned above the nav bar.
- iOS Safari no longer zooms into text fields; fallbacks for older Safari/Firefox/Android (`100vh`, `-webkit-backdrop-filter`, `color-mix`).
- Add to Home Screen: app icon, manifest and full-screen app mode on iPhone and Android.
- New `npm run e2e:mobile` device sweep (6 devices).
### Added
- **Limit and stop-loss orders** in Robin U: buy at or below a price, sell at or above, or a stop-loss that sells if the price falls to your level. Good until the round ends, up to 20 open, checked every market tick through the normal execution engine; a limit never fills worse than its price. Orders that trigger but can't fill (cash, shares, size) are cancelled with a notification. Open orders listed on the portfolio and stock pages with Cancel.
- Server: `jotos.limit_orders`, `jotos_add_limit_order`, `jotos_cancel_limit_order`, `jotos_my_orders`, per-tick `check_limit_orders` (reuses the place-order logic via `jotos.execute_order`).

## [0.8.0] — 2026-12-01 — Passcode sign-in, divisions (server), reliability
### Added
- **Sign in with email + a 6-digit passcode** on a phone-style keypad. No more emailed links. Guests can keep their citizen by adding an email and passcode; signed-in citizens can change their passcode in Citizen ID.
- **Divisions** (Bronze → Silver → Gold → Platinum → Jottonia Elite, groups of 30, top 20% promoted / bottom 20% relegated each round; sitting a round out drops one division). Division card with ladder and zones on the Rich List; "My division / Everyone" boards online.
- **Rank alerts** when you climb, take or lose #1, or enter/leave the promotion or relegation zone (max one per 30 min; toggle in Citizen ID).
- **Tap any citizen** on the boards to see their Citizen ID: division, this round's stats, equipped items, biggest holdings, best trade, trophies and All-Time.
- **Friends Beta:** "Send feedback" in Citizen ID (bug / idea / other, stored server-side with screen, device and version — never email); one-time beta welcome on the home screen; beta labels on the title screen and website.
- Reliability: `jotos_health` check, nightly in-database backups (14 days), hourly GitHub watchdog, ops runbook (`docs/OPERATIONS.md`); rehearsed the 1 January round reset and a 50-citizen load test.
### Fixed
- Gold "J" of the JOTTONIA / JotOS lettering no longer clipped.

## [0.7.1] — 2026-11-30 — Robin U redesign
### Changed
- **Robin U looks like a real modern broker app (parody):** black canvas, one big balance that follows your finger along a bare line chart, the whole screen turns green on up days and orange-red on down days, 1D/1W/1M/ALL range pills, Buying power row, Stocks and Watchlist rows with sparklines and price pills, Top movers cards.
- Stock pages: big price, scrubbable chart, Your position, About with Show more, Key statistics, Fundamentals and News, with a Trade button (Buy/Sell).
- **Full-screen order ticket:** shares with quick 1/10/100/Max, market price, estimated cost → Review order → **swipe up to submit** (or press Enter) → Order filled.

## [0.7.0] — 2026-11-30 — 1,000 companies, 11 sectors
### Added
- **The Jottonia Exchange lists 1,000 companies online** (36 in the offline demo), generated deterministically from a 2,000-company universe: 11 real-world-style sectors, ~50 industries, five size tiers from mega caps to penny stocks.
- **Fundamentals** on every stock: P/E, EPS (updated by each earnings report), revenue, net margin, debt/equity, earnings cadence. Earnings stories quote reported vs expected EPS.
- **Robin U → Markets screener:** search, sector chips, size and industry filters, sort by market cap, gainers, losers, P/E, dividend or name; sector index cards on the portfolio screen.
- **Times "Wire"** for minor small-company news; sector-wide stories name the biggest companies; one "listing wave" story when many companies list at once; daily brief reports Jot-12 plus market breadth.
### Changed
- Economy 0.3.0: hand-made companies moved onto the 11 sectors (e.g. cars → Consumer Discretionary, studios → Communication Services, gold mining → Materials). Loss-making companies pay no dividend.
- Online feed `jotos_market` sends compact quotes for every company and chart history only for tracked stocks (Jot-12, holdings, watchlist, viewed) via `jotos_history`; the server world row is trimmed for scale.

## [0.6.0] — 2026-11-30 — Monthly rounds
- **Rounds are now monthly** (A-015): reset at 00:00 on the 1st, Los Angeles time; the current round runs to 1 Jan 2027 as the *December 2026* round. Copy changed week → round throughout (Rich List, recap, widget, onboarding, settings, Bank, achievements, site).
- **Top 100 All-Time BallerJottonians**: new Rich List tab; server RPC `jotos_all_time` sums Ꞩ gained/lost across archived rounds + live round.
- **Automated wipe announcements**: Treasury notices in the Jottonia Times 7 d / 3 d / 24 h / 1 h before each wipe (server `after_tick`, local engine), plus the 24 h reminder notification.
- Awards carry the round's end time; achievements renamed Round Veteran / Round Champion.
- Migration `20261130170000_jotos_monthly_rounds.sql` (applied); E2E covers the All-Time tab.

## [0.5.0] — 2026-11-30 — The Sunday reset as an event
### Added
- **Season recap screen** shown once after each reset: rank, final net worth, return, fame, trophies, best trade, biggest splurge, top holding, and the week's honours.
- **Weekly honours** across all citizens: Top Tycoon, Most Famous, Best Trade, Biggest Spender, Busiest Trader — stored on the server, winners notified, a Jottonia Times story ("Weekly Champion crowned…"), and a **Weekly honours** section in the Rich List Hall.
- **Daily Market Brief** notification once per market day (Citizen ID → Notifications to turn off).

## [0.4.0] — 2026-11-30
### Changed
- **Currency renamed Penn → Spenn, symbol Ꞩ** (S with an oblique stroke). Every price, the Bank, notifications and server messages now read e.g. Ꞩ1,000,000. The laurel emblem and favicon are a stroked S. Money-related puns updated (Spenn-Sign Cufflinks, Eau de Spenn, Spenn Punch, Platinum Spenn Account); place names (Penn Street, Penn Avenue, Tower of Penn) kept.
- The Ꞩ glyph is loaded from a tiny Noto Sans/Serif subset so it renders on every device.
- Amounts are stored as integers, so no balances or saves changed.

## [0.3.3] — 2026-11-30
### Changed
- "Friend leagues" are now **VIP Lists** everywhere players see them: the Rich List **VIP** tab, **VIP pass** codes, "Send VIP pass", "Get on a VIP List → Get in", and "New VIP" notifications. (Internal/database names unchanged.)

## [0.3.2] — 2026-11-30
### Added
- **Play as guest** (online, no email): anonymous Supabase account; guests can attach an email later in Citizen ID to keep their citizen. Works once "Allow anonymous sign-ins" is enabled in Supabase.
- Friendly messages for the sign-in email rate limit and for disabled guest play; sign-out warns guests without an email.

## [0.3.1] — 2026-11-30
### Changed
- Supplied harbour art is now the **lock screen** (default start screen, live clock + date) and the **title-screen background**.
- Device-local time shown top-left on every screen before the home screen, like a real phone.

## [0.3.0] — 2026-11-30 — Phase 3 (part 1)
### Added
- **Friend leagues** (online): create a league, share a 6-character invite code or link, private standings, leave/ownership hand-off, empty leagues auto-removed.
- **Price alerts**: one-shot "rises to / falls to" alerts per stock (up to 10), in the offline demo and on the server.
- **Season reminder**: a single factual notification 24 h before the Sunday cutoff (can be turned off).
- **12 new companies** (24 total) — IPO'd into the live market with Times stories; no invented history.
- **20 new luxury goods** (40 total), from a JotWatch to a mountain castle.
- **Rate limits** on the server: 30 order fills and 20 store actions per citizen per minute.
### Changed
- **Economy 0.2.0 balance:** zero-mean unscheduled company news and symmetric macro stories (new "Luxury Tax" story). Average weekly return for a diversified holder fell from ~+2.9% to ~+1.3%.
- Start screen: Neon art is the default until the supplied lock-screen art file is added; the lock screen then becomes the default automatically, with a live clock and date.
- Robin U only lists companies that are actually trading, so the app can't crash on a not-yet-listed ticker.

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
