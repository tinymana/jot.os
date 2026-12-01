# Decision Log

Statuses: **APPROVED** (by the creative director) · **PROPOSED** (default in use, reversible, awaiting approval) · **REJECTED**.
Never silently change an approved rule; add a new entry that supersedes it.

## Approved
| ID | Decision | Source |
|---|---|---|
| A-001 | The product is a persistent multiplayer economic sim experienced through a fictional phone OS (JotOS), not a dashboard or real brokerage. | Master brief |
| A-002 | No real money, wagering, cash-out, pay-to-win or real-world-value assets. | Master brief |
| A-003 | Weekly seasons with equal restart; lifetime cosmetic achievements persist; permanent rewards never affect money. | Master brief |
| A-004 | Server-authoritative, deterministic, seeded market; integer/exact money; double-entry ledger. | Master brief |
| A-005 | Work proceeds in phases with approval gates; no paid infrastructure, deployment or destructive migrations without approval. | Master brief |
| A-006 | All work goes in the `tinymana/jot.os` repository (not `skidoodle`). | Creative director, 2026-11-30 |
| A-007 | A project website with features, dev notes and a portal to play is part of the repo. | Creative director, 2026-11-30 |
| A-008 | Economy defaults approved as-is: P1,000,000 start; Sunday 00:00 America/Los_Angeles reset; 60 s ticks; 0.1% fee (min P1) with size slippage; duplicate items ×0.5 fame, resale removes fame; possessions at resale value (supersedes P-001–P-004, P-007, P-008). | Creative director, 2026-11-30 |
| A-009 | Proceed with Phase 2 online play on Supabase **free tier only**; no paid plans or public launch without asking. | Creative director, 2026-11-30 |
| A-010 | Host the backend in the existing free project `tiny-mana-jams` (2-project free limit reached), isolated in its own private `jotos` schema. | Creative director, 2026-11-30 |
| A-011 | Standing approval for Supabase migrations and deploys to the JotOS backend. | Creative director, 2026-11-30 |
| A-012 | Website published on GitHub Pages from the `gh-pages` branch (built by GitHub Actions). | Creative director, 2026-11-30 |
| A-013 | Currency renamed **Penn → Spenn**, symbol **Ꞩ** (U+A7A8, S with oblique stroke) — supersedes P-014. Place names (Penn Street/Avenue, Tower of Penn) unchanged. Glyph supplied by a Noto Sans/Serif subset because the main fonts lack it. | Creative director, 2026-11-30 |
| A-014 | Custom SMTP email sender configured in Supabase (lifts the built-in ~2 emails/hour limit; Supabase's default custom-SMTP limit is 30/hour, adjustable under Auth → Rate Limits). | Creative director, 2026-11-30 |
| A-015 | **Monthly rounds** replace weekly seasons (supersedes the weekly part of A-003 and the Sunday reset of A-008): each round ends at 00:00 on the 1st, America/Los_Angeles (12 rounds/year). Everything economic resets; trophies/titles/achievements persist. **Top 100 All-Time BallerJottonians** ranks the sum of Ꞩ gained/lost (final net worth − starting grant) across all rounds plus the live round. Automated Times notices 7 d / 3 d / 24 h / 1 h before each wipe, plus a 24 h notification. The round running on 2026-11-30 was extended to 2027-01-01 08:00 UTC and becomes the December 2026 round. | Creative director, 2026-11-30 |
| A-016 | **Fame resets each round** with the possessions that grant it (supersedes P-007's open question). Trophies, titles, achievements and Hall of Fame records persist. Matches the original game as remembered by the creative director. | Creative director, 2026-11-30 |
| A-017 | Custom domain **spenn.now** for the website and game (GitHub Pages via `public/CNAME`; DNS A records → GitHub Pages, `www` CNAME → tinymana.github.io). | Creative director, 2026-11-30 |
| A-018 | **Email + 6-digit passcode sign-in** replaces magic links ("this email thing is too much"). Phone-style passcode keypad; no emails are sent (Supabase "Confirm email" off). Guests keep their citizen by adding email + passcode. Forgotten passcodes are reset by the owner during the beta. A 6-digit code is weak protection, acceptable only because Spenn is fictional; Supabase rate-limits sign-in attempts. | Creative director, 2026-12-01 |
| A-019 | **Limit and stop-loss orders** approved as the next feature alongside player companies: good-til-round-end, ≤20 open, no cash reservation (cancel if unaffordable at trigger), limits never fill worse than their price, stops sell at market. | Creative director, 2026-12-01 |
| A-020 | **Player-founded companies** approved (classic Jottonia DNA): online only; one per citizen per round, ≤50 per round; Ꞩ50k fee + Ꞩ200k founder stake at Ꞩ10/share; founder product announcements Ꞩ20k, once per market day, seed-decided 55% hit / 45% flop; dividend policy none/low/high; bankrupt at the Ꞩ1 floor; all close at round end. | Creative director, 2026-12-01 |
| A-021 | Creative director: "add as much as we can" from the classic game: Jot Motors, Marina, Jotbnb (property rent) now; Jotter rumours, bank loans, Jotheby's auctions and City Hall next. Locked teaser apps may be implemented. | Creative director, 2026-12-01 |
| A-022 | **Tribute to Jahn Otto Andersen**, creator of the original Jottonia: the Credits card, the website footer line and the Times feature "The Man Who Drew the Map" with the Andersen Monument art. He gave his blessing in a private message to the creative director: "Absolutely — I would love to see it up and running again!" Name only, no link or contact details in the game. | Creative director, 2026-12-01 (blessing received the same day) |

## Proposed (in use as reversible defaults — please approve, amend or reject)
| ID | Decision | Default | Rationale / alternatives |
|---|---|---|---|
| P-001 | Starting capital | **P1,000,000** per season | From brief. Alternative: P100k for more "rags to riches". |
| P-002 | Season cutoff | **Sunday 00:00 America/Los_Angeles**, UTC storage, DST-aware | From brief. Must be confirmed before production. |
| P-003 | Tick cadence | **60 s** production; demo offers 10 s / 2 s | Load-test before locking. 1 market day = 1,440 ticks. |
| P-004 | Execution | Market orders + limit/stop orders (A-019), long-only, cash-backed; spread 8+400σ bps; slippage 500 bps per 1× depth; fee 0.10% (min P1); max 25% of depth | Limit orders, shorts, leverage deferred until economy approval. |
| P-005 | Order-pressure impact | 3% per 1× depth, capped 3%/tick, decays with X | Kept below slippage so self-pumping always loses. |
| P-006 | Price bounds | ±8%/tick clamp; 15%/15-tick circuit breaker → 5-tick halt | |
| P-007 | Fame formula (reset approved — A-016) | Fame = Σ fame of owned items; duplicates ×0.5ⁿ; resale removes that copy's fame; fame resets weekly | Alternative: fame persists partially (would need care to avoid carried advantage). |
| P-008 | Possession valuation | Resale value (flat % of price, no depreciation yet) | Alternative: depreciation over time / condition. |
| P-009 | Securities valuation | Mid price | Alternative: bid (more conservative). |
| P-010 | Dividends | Daily, ex-dividend price drop | Weekly payouts would be lumpier. |
| P-011 | Universe size | 12 companies & 20 goods for the slice → 50 & 100 at launch | |
| P-012 | Stack & hosting | TypeScript + React 18 + Vite; custom SVG charts (no chart lib); Supabase (Auth/Postgres/Realtime) + scheduled worker in Phase 2; static site on GitHub Pages or Vercel | **Nothing provisioned.** Needs budget approval. |
| P-013 | Auth | Email magic link (Supabase Auth, PKCE flow); offline demo stays local & noncompetitive | **Implemented.** Alternatives: OAuth (Apple/Google). Shared auth users with other games in the same project. |
| ~~P-014~~ | Currency glyph (superseded by A-013) | Plain **"P"** prefix (e.g. P1,250.00) in UI; the laurel ₱-style emblem is used only as art | Avoids using a real currency symbol (₱ is the Philippine peso). |
| P-015 | Demo rivals | 6 simulated citizens with fixed strategies populate the local Rich List; clearly labelled "DEMO RIVAL"; never move the market | Removed in online seasons. |
| P-016 | Supplied art | Splash (Orbit/Emerald) and Jottonia panorama used as provided; title screen rebuilt in CSS/SVG because the concept image has baked-in UI | Pending rights review — see `ASSET_MANIFEST.md`. |
| P-017 | Offline catch-up cap | 20,160 ticks (~14 days); beyond that the market sleeps | |
| P-018 | Late joiners | Start with standard grant at join; ranked from join | Alternative: no joining after day N. |
| P-019 | Online order pressure | Net signed order flow per ticker during a tick becomes one bounded impact on the next tick | Same caps as local (3%/tick). |
| P-020 | Client refresh | Poll market every 5 s, citizen state every 20 s or on new tick, leaderboard every 30 s (no Realtime yet) | Realtime channel later if needed. |
| P-021 | Worker code delivery | Edge Function entry imports the bundled worker from GitHub raw, **pinned to a commit SHA** | Avoids hand-copying the bundle; redeploy to change the pin. |

| P-022 | Balance tuning (economy 0.2.0) | Company event weights: flop 17 / contract 17 (was 14/20); macro stories 3 up / 3 down (added Luxury Tax) | Diversified weekly mean ≈ +1.3% (was ≈ +2.9%); not an approved-rule change (A-008 untouched) |
| P-023 | New listings | New companies IPO at reference price into the running market with a news story; history starts at IPO | Consistent with "never fabricate history" |
| P-024 | League limits | 3–30 char names, 6-char invite codes, ≤50 members per league, ≤10 leagues per citizen; ranked by this week's net worth | Leagues share the global market |
| P-025 | Rate limits | 30 fills / 20 store actions per citizen per minute | Anti-spam; tune with load testing |
| P-027 | Market expansion (economy 0.3.0) | **11 sectors** modelled on real exchange classification, ~50 industries; deterministic generated universe of 2,000 (24 hand-made first); **online lists 1,000**, offline demo 36; five size tiers (mega→micro) set price, liquidity depth, volatility, news rate and earnings cadence (weekly for mega/large, every 4 weeks otherwise); fundamentals (EPS, P/E, revenue, margin, debt/equity) with EPS updated by each earnings report; loss-makers pay no dividend | Thin small caps are riskier (wider spread, more slippage, faster moves). 2,000 online later after load data. |
| P-026 | Price alerts | One-shot, ≤10 per citizen, evaluated each tick on mid price | Persist across seasons until triggered or removed |

## Creative-director requests (2026-11-30)
| ID | Request | Implemented as |
|---|---|---|
| C-001 | Use the supplied lock screen as the start screen instead of the Neon splash | Swipe-up lock screen, default; supplied art slot at `src/assets/lockscreen.*` |
| C-002 | Let players put their own picture as the phone background | Device-local photo wallpaper in Citizen ID (not uploaded; no moderation needed) |

| C-003 | Friend hit "email rate limit exceeded" on sign-in | Guest play (anonymous auth, upgradeable to email); custom SMTP since configured (A-014) |

| C-005 | "Robin U as close as possible to the real broker app — it's the whole pun" | Parody redesign: black canvas, one big balance, bare scrubbable line, whole screen turns green/orange-red with the day, range pills, price pills, Trade button, full-screen order ticket with Review → swipe-up-to-submit. **Own** name, robin-in-mortarboard mark, colours (#1ed36f / #ff5a3c), Inter font and code; no copied logo, artwork, proprietary font or pixel layouts; in-app line says it's a parody, not affiliated. Flagged for rights review before launch. |
| C-004 | "League sounds weird — make it more VIP List" | Player-facing rename: League → VIP List, invite code → VIP pass, Friends tab → VIP |

## Rejected
| ID | Decision | Why |
|---|---|---|
| R-001 | Using the title-concept image directly as the title screen | Text and buttons are baked into the art; would be inaccessible and duplicate real controls. |
| R-002 | Fabricating chart history | Brief forbids it; history is produced by running the real simulation (warm-up). |
