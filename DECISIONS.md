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

## Proposed (in use as reversible defaults — please approve, amend or reject)
| ID | Decision | Default | Rationale / alternatives |
|---|---|---|---|
| P-001 | Starting capital | **P1,000,000** per season | From brief. Alternative: P100k for more "rags to riches". |
| P-002 | Season cutoff | **Sunday 00:00 America/Los_Angeles**, UTC storage, DST-aware | From brief. Must be confirmed before production. |
| P-003 | Tick cadence | **60 s** production; demo offers 10 s / 2 s | Load-test before locking. 1 market day = 1,440 ticks. |
| P-004 | Execution | Market orders only, long-only, cash-backed; spread 8+400σ bps; slippage 500 bps per 1× depth; fee 0.10% (min P1); max 25% of depth | Limit orders, shorts, leverage deferred until economy approval. |
| P-005 | Order-pressure impact | 3% per 1× depth, capped 3%/tick, decays with X | Kept below slippage so self-pumping always loses. |
| P-006 | Price bounds | ±8%/tick clamp; 15%/15-tick circuit breaker → 5-tick halt | |
| P-007 | Fame formula | Fame = Σ fame of owned items; duplicates ×0.5ⁿ; resale removes that copy's fame; fame resets weekly | Alternative: fame persists partially (would need care to avoid carried advantage). |
| P-008 | Possession valuation | Resale value (flat % of price, no depreciation yet) | Alternative: depreciation over time / condition. |
| P-009 | Securities valuation | Mid price | Alternative: bid (more conservative). |
| P-010 | Dividends | Daily, ex-dividend price drop | Weekly payouts would be lumpier. |
| P-011 | Universe size | 12 companies & 20 goods for the slice → 50 & 100 at launch | |
| P-012 | Stack & hosting | TypeScript + React 18 + Vite; custom SVG charts (no chart lib); Supabase (Auth/Postgres/Realtime) + scheduled worker in Phase 2; static site on GitHub Pages or Vercel | **Nothing provisioned.** Needs budget approval. |
| P-013 | Auth | Email magic link (Supabase Auth); guest tutorial stays local & noncompetitive | Alternatives: OAuth (Apple/Google). |
| P-014 | Currency glyph | Plain **"P"** prefix (e.g. P1,250.00) in UI; the laurel ₱-style emblem is used only as art | Avoids using a real currency symbol (₱ is the Philippine peso). |
| P-015 | Demo rivals | 6 simulated citizens with fixed strategies populate the local Rich List; clearly labelled "DEMO RIVAL"; never move the market | Removed in online seasons. |
| P-016 | Supplied art | Splash (Orbit/Emerald) and Jottonia panorama used as provided; title screen rebuilt in CSS/SVG because the concept image has baked-in UI | Pending rights review — see `ASSET_MANIFEST.md`. |
| P-017 | Offline catch-up cap | 20,160 ticks (~14 days); beyond that the market sleeps | |
| P-018 | Late joiners | Start with standard grant at join; ranked from join | Alternative: no joining after day N. |

## Rejected
| ID | Decision | Why |
|---|---|---|
| R-001 | Using the title-concept image directly as the title screen | Text and buttons are baked into the art; would be inaccessible and duplicate real controls. |
| R-002 | Fabricating chart history | Brief forbids it; history is produced by running the real simulation (warm-up). |
