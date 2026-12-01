# JotOS — Economy & Simulation Rules

> Economy version **0.3.0** (Phase 3 balance pass; approved defaults in DECISIONS A-008 unchanged). Every number below is a **configurable proposal** (see `src/engine/config.ts`), not an approved rule. Changing a value after approval requires a `DECISIONS.md` entry and a version bump.

## 1. Money
- Unit: **Spenn (Ꞩ)**. Stored as **integer minor units** (1 Ꞩ = 100 minor, "centipenn"). `Number.isSafeInteger` is asserted on every ledger amount. No floating-point money anywhere.
- Rounding: basis-point maths rounds half away from zero (`applyBps`). Execution prices round **against the trader** (buys `ceil`, sells `floor`) so rounding never creates money.
- Fame is **not money** and never enters net worth.

## 2. Double-entry ledger
Every transaction's entries sum to exactly zero. Citizen cash accounts (`cash:<id>`) may never go negative; system accounts are the explicit sources and sinks:

| Account | Role | Money flow |
|---|---|---|
| `sys:treasury` | Starting grants | **Creation** |
| `sys:issuers` | Dividends paid by listed companies | **Creation** |
| `sys:market` | Simulated liquidity provider / counterparty | Transfer (absorbs P/L of players' trades) |
| `sys:fees` | Trading fees | **Destruction** |
| `sys:jotazon` | Store purchases in, resale out | Net destruction (resale < price) |
| `sys:season_close` | Leftover cash at season end | **Destruction** |

`reconcile()` rebuilds all balances from the journal and checks: each tx balanced, cached = rebuilt, no negative citizen cash, total nets to zero. The Bank app shows the live audit result.

## 3. Net worth & valuation
`Net worth = cash + Σ(shares × mid price) + Σ(possession resale value) − loan balance`.
- Securities marked at **mid** (between bid and ask) — consistent for players and rivals.
- Possessions at **resale value** (= liquidation value).
- At season cutoff, valuation uses the **last tick before the cutoff**; ticks at/after the cutoff belong to the next season.

## 4. Market model (per tick)
Each company has a permanent log-price component **F** (fundamental) and a transient log deviation **X**. Price = `exp(F + X)`, quantised to minor units, floored at Ꞩ1.

```
regime ∈ {calm, bull, bear, volatile}    (Markov; switch prob = 0.5/day)
m   = N(0,1)·σ_mkt/√T·volMult + regimeDrift/T          σ_mkt = 1.2%/day
s_k = N(0,1)·σ_sec/√T·volMult  (+ sector event)          σ_sec = 1.0%/day
e_i = N(0,1)·σ_i/√T·volMult                               σ_i  = 1.2–4.0%/day
ΔF  = μ_i/T + β_i·(m + macro) + s_k + e_i + events + dividendDrop − pull·(F − ln ref)
X'  = 0.985·X + rumorJumps + queuedOrderImpact
```
T = ticks per market day (1,440). `pull` = 1%/day keeps a persistent market playable for months.

**Bounds:** per-tick move clamped to ±8% (excess pushed into X so it unwinds gradually). **Circuit breaker:** >15% move over 15 ticks halts trading for 5 ticks (news notice published). Price floor Ꞩ1.

**Determinism:** all randomness is `hash(seed, stream, tick, key)` — counter-based, order-independent, reproducible. Parameters are versioned. In production the seed is server-only; clients see outcomes, never future draws.

## 5. Events & news (one coherent timeline)
| Event | Frequency | Impact (log) |
|---|---|---|
| Earnings (scheduled, published calendar) | 1 per company per market week | N(0,1)·4.5%, clamp ±15% → beat / in-line / miss |
| Product launch / flop | ~0.35 company events/day, weighted | +2–8% / −2–7% |
| Contract win | 〃 | +1.5–6% |
| Analyst upgrade / downgrade | 〃 | ±1–3.5% |
| Scandal | 〃 | −6–16% |
| Rumor → confirmed (55%) / denied | 〃 | ±2–6% transient; confirmed converts to permanent, denied unwinds 80% |
| Sector boom / supply disruption | 0.08/day per sector | ±2–6% × 0.6–1.3 per member |
| Macro (rate cut/hike, GDP beat/miss, gold rush) | 0.6/day | ±0.5–2.5% × beta |
| Regime change | ~0.5/day | changes drift/vol |
| Daily market brief | each market day | none (summary) |

Every price-moving event generates its article at the same tick. Rumors are labelled **RUMOR · UNVERIFIED**; resolutions link back.

## 5b. Listed universe (economy 0.3.0 — DECISIONS P-027)
- `UNIVERSE` = 24 hand-made companies + generated companies, 2,000 total, generated deterministically from the company's index (`src/engine/universe.ts`). A market lists the first `universeSize` (online 1,000; offline demo 36). Growing it IPOs the new companies at their reference price — more than 6 at once become one "listing wave" story.
- **Sectors (11):** Information Technology, Health Care, Financials, Consumer Discretionary, Consumer Staples, Communication Services, Industrials, Energy, Materials, Utilities, Real Estate — each with its own factor shock, volatility, beta, dividend, P/E, margin and leverage ranges.
- **Tiers:**

| Tier | Share of listings | Price | Market cap | LP depth | Vol × | News rate × | Earnings |
|---|---|---|---|---|---|---|---|
| Mega | ~3% | Ꞩ120–900 | Ꞩ150–900bn | Ꞩ55–90m | 0.8 | 1.0 | weekly |
| Large | ~12% | Ꞩ40–420 | Ꞩ20–150bn | Ꞩ20–50m | 0.9 | 0.6 | weekly |
| Mid | ~30% | Ꞩ15–160 | Ꞩ3–20bn | Ꞩ6–20m | 1.1 | 0.3 | 4-weekly |
| Small | ~35% | Ꞩ4–60 | Ꞩ0.4–3bn | Ꞩ2–6m | 1.3 | 0.15 | 4-weekly |
| Micro | ~20% | Ꞩ1.5–15 | Ꞩ50–400m | Ꞩ0.6–1.6m | 1.6 | 0.08 | 4-weekly |

- **Fundamentals:** EPS = price ÷ sector P/E at listing (loss-makers negative); revenue = |EPS × shares ÷ margin|. At each report, reported EPS = expected × e^(2.5 × surprise impact), so P/E drifts between reports. Display only — never money.
- **News volume** at 1,000 companies ≈ 170 stories per market day; minor small-company stories go to the Times "Wire". Daily brief: Jot-12 = the first 12 hand-made companies, plus breadth across all listings.
- **Server load:** ≈1.7 ms per tick for 1,000 companies; the world row keeps 16 raw prices + the open candle per company; catch-up writes at most 40,000 price rows per run.

## 5c. Citizen companies (DECISIONS A-020)
- **Founding:** Ꞩ50,000 registration fee to `sys:registry` (destroyed) + Ꞩ200,000 from cash to `sys:market` for 20,000 founder shares at the Ꞩ10.00 IPO price (cost basis Ꞩ200,000). Net worth falls by the fee only.
- **Definition:** small cap, 20m shares, LP depth Ꞩ3m, volatility = sector range × 1.4, beta from the sector, news rate ×0.5, weekly earnings, dividend 0 / 0.05% / 0.10% per market day (ex-dividend drop applies). Deterministic from the stored row (`playerCompanyDef`), identical on server and client.
- **Founder announcement:** Ꞩ20,000 (destroyed); outcome from the secret seed: 55% launch +2–8%, 45% flop −2–7% (permanent, log). Expected move ≈ +0.7%; for a founder holding the full stake (~Ꞩ200k) that is ≈ Ꞩ1.4k against a Ꞩ20k cost, so it can't be farmed even with a much larger position.
- **Bankruptcy:** price at the Ꞩ1 floor after a tick → delisted; positions deleted (worthless), open limit orders cancelled. Per-tick move limits mean a collapse takes many ticks.
- **Round end:** citizen companies close with the round (everything resets anyway).

## 5d. Jotter rumours (A-021)
- Cost Ꞩ25,000 (destroyed to `sys:registry`); ≤3 per citizen per market day; one per ticker per 60 ticks.
- Effect: transient log move of 1–2.5% (seed-decided) × tier multiplier (mega 0.4, large 0.6, mid 1, small 1.3, micro 1.6), direction from the chosen template; unwinds with the usual 0.985/tick transient retention (half-life ≈ 46 ticks).
- Anti-farming: for the largest allowed order in the thinnest market of each tier, best-case gain minus round-trip spread, slippage and fees is below the cost (`player-companies.test.ts`).

## 5e. Loans (A-021)
- Borrow: `sys:bank` → cash (money in), debt recorded on the account as a liability; net worth unchanged at the moment of borrowing. Limit: total debt ≤ 50% × net worth.
- Interest: 0.20%/market day added to the debt (≈6% per 31-day round) — above the market's typical drift, so leverage has negative expected value but higher variance.
- Margin call (checked every tick): if cash + securities + possessions < 1.25 × debt, positions are sold largest-first at market and cash repays the loan.
- Round end: net worth (assets − debt) is archived; the new round starts debt-free.

## 6. Dividends
Payers distribute once per market day: `perShare = round(price × dividendPerDay)`. On the same tick the fundamental drops by `ln(1 − perShare/price)` (ex-dividend), so dividends are cash flow, **not free money**. Paid from `sys:issuers`.

## 7. Execution model (market orders, long-only, cash-backed)
- Quote: `bid/ask = mid ∓ half-spread`, spread = `8 + 400·σ_i` bps (≈13–24 bps).
- Size slippage: `slip_bps = 500 × notional/depth` (depth = simulated LP liquidity, Ꞩ14m–Ꞩ70m).
- Buy price = `ceil(ask × (1+slip))`; sell = `floor(bid × (1−slip))`.
- Fee = `max(Ꞩ1, 0.10% × gross)`.
- Limits: integer shares 1…1,000,000; notional ≤ 25% of depth.
- **Server quotes only.** Orders carry `expectedTick`; if the market ticked, the order is rejected as **stale** and the player re-confirms. Client prices/timestamps are never trusted.
- **Idempotency:** each order/purchase carries a key; replays return the original result.
- **Aggregate pressure:** each fill queues impact `min(3% × notional/depth, 3%)` applied on the next tick, decaying via X.
- **Loop safety:** impact coefficient (3%) < slippage coefficient (5%) per unit depth, plus spread and fees, so buy → wait → sell can't profit from your own impact. Covered by a test.

## 8. Luxury goods & fame
- 20 items (slice), Ꞩ45 → Ꞩ25,000,000. Fields: id, category, description, art, price, resale bps, fame, rarity, per-player limit, season scope, equip slot.
- **Resale** always < price (0–92%), flat, no depreciation yet → no buy/resell arbitrage.
- **Fame:** the *n*-th copy (0-based, counting copies currently owned) grants `floor(fame × 0.5ⁿ)`. Selling removes exactly the fame that copy granted, so fame = Σ fame of owned items and can't be pumped.
- Owned vs **equipped**: one per slot (outfit, neck, wrist, phone, ride, home); purely cosmetic.

## 9. Rounds (monthly — DECISIONS A-015)
Boundaries: `seasonFor(now)` finds the most recent 1st-of-month 00:00 in America/Los_Angeles and converts it to UTC (DST-safe); round ids are `R<yyyy>-<mm>` and the player-facing name is the month ("December 2026"). Wipe notices are published in the Times 7 d, 3 d, 24 h and 1 h before the cutoff (only the most urgent if the server was down). **All-Time score** = Σ over archived rounds of (final net worth − starting grant) + the live round's current P/L; top 100 shown. Rollover is **idempotent** (calling it again for an old cutoff is a no-op) — the server version will also use a unique job key. Leftover cash is destroyed through `sys:season_close`, the ledger restarts, and a new grant is issued. Seasons in which the citizen did nothing aren't archived.

## 10. Offline progression
The world advances deterministically from the last processed tick to *now* (catch-up cap 20,160 ticks ≈ 14 days at 60 s). Beyond the cap the market "sleeps" (skipped). Locally this runs in the browser; in production a scheduled worker runs every tick.

## 11. Balance — first report (`npm run balance -- 200`)
200 independent simulated 7-day seasons, real engine, 0.3% rebalance cost:

| Strategy | Mean | Median | p5 | p95 | Win rate | Best-in-season |
|---|---|---|---|---|---|---|
| Cash | 0.0% | 0.0% | 0.0% | 0.0% | 0% | 18 |
| Equal-weight hold | +2.9% | +2.7% | −5.6% | +13.6% | 69% | 10 |
| Single random stock | +3.3% | +2.4% | −17.0% | +26.9% | 57% | 73 |
| Momentum (daily) | +1.2% | +1.6% | −14.6% | +17.4% | 57% | 35 |
| Dividend basket | +2.7% | +2.1% | −7.1% | +15.2% | 67% | 29 |
| Contrarian (daily) | +1.5% | +1.4% | −11.8% | +18.1% | 56% | 35 |

**Reading:** no strategy dominates; concentration wins the most weeks but has the worst tail; diversification is steadier. **Tuning notes:** average weekly drift (~+3%) is a little generous — consider trimming company drift or bull-regime drift; event frequency may need raising so news-driven trades matter more. The CI test (`balance.test.ts`) asserts no strategy wins every week, none is best >75% of the time, and weekly returns stay in a playable band.

## 11b. Balance — economy 0.2.0 (`npm run balance -- 120`, 24 companies)

| Strategy | Mean | Median | p5 | p95 | Win rate | Best-in-season |
|---|---|---|---|---|---|---|
| Cash | 0.0% | 0.0% | 0.0% | 0.0% | 0% | 19 |
| Equal-weight hold | +1.3% | +1.2% | −7.4% | +12.4% | 60% | 6 |
| Single random stock | +1.5% | +2.0% | −19.3% | +33.3% | 53% | 34 |
| Momentum (daily) | −0.7% | −0.1% | −15.8% | +15.0% | 49% | 19 |
| Dividend basket | +1.0% | +0.7% | −9.3% | +14.1% | 57% | 19 |
| Contrarian (daily) | +0.1% | −1.6% | −14.0% | +19.8% | 42% | 23 |

Changes: company event weights flop 17 / contract 17 (was 14 / 20); macro stories now three positive and three negative (added "Luxury Tax"). Result: the market no longer drifts up ~3% a week; losing weeks are common for every strategy; concentration still wins most often but with the widest tails.

## 12. Assumptions needing approval
See `DECISIONS.md` (P-001 … P-012).
