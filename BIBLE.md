# JotOS — Game Bible

> Canonical product & game design document. **Status: v0.1 (Phase 0 draft, awaiting creative-director approval).**
> Changes to anything marked **APPROVED** require an entry in `DECISIONS.md`. Numbers here are *proposed* unless marked otherwise; the live values are in `src/engine/config.ts` and `ECONOMY.md`.

Studio: Tiny Mana Studios · Working titles: **Jottonia** (the republic), **JotOS** (its phone OS), **Spenn / Ꞩ** (currency), **Robin U** (trading app). Motto: *In Gold We Trust*. All names, branding and historical references are **provisional pending rights review** and contact with the original creator. The remembered Sunday reset is a design requirement, not a verified historical fact.

---

## 1. Vision

A persistent multiplayer economic simulation experienced entirely through a fictional smartphone. You are a new citizen of the Investor's Republic of Jottonia. You read the news, buy and sell satirical stocks, splurge on ridiculous status symbols, watch your net worth and fame, and compare yourself with friends. Every week the slate is wiped clean and everyone competes again.

**Core fantasy:** becoming *somebody* in a cartoonishly capitalist society.

**Retro DNA:** the early-2000s browser "investor republic" game — the joy of accumulating ridiculous wealth, buying status symbols, reading market news and beating your friends — rebuilt with the feel of modern mobile trading apps and life sims.

**Session shape:** satisfying in a **two-minute check-in** (glance at the widget, read the brief, make one decision) *and* in a long trading session. Players never need to stay connected to earn or lose money.

### The loop we protect above all else
A player can open JotOS on a phone, immediately understand the fictional world, make an interesting investment decision, see its consequences, purchase something ridiculous, compare progress with friends and want to return tomorrow.

## 2. Pillars
1. **The phone is the game.** No dashboards. Every feature is an app on JotOS.
2. **Readable markets.** News and prices share one timeline. Players can reason about why things moved, but nothing is guaranteed.
3. **Status is a tradeoff.** Luxury buys fame and costs net worth. You rarely maximise both.
4. **Fresh every month.** Equal restart on the 1st; lifetime glory persists, money does not.
5. **Fair and honest.** No pay-to-win, no real money, no cash-out, no deceptive urgency, no fake system prompts.

## 3. World
- **The Republic of Jottonia:** a sun-drenched, gold-obsessed coastal republic. Marble columns, a harbour of superyachts, a capitol dome, an airship over the skyline, a lion statue in sunglasses.
- **Tone:** affectionate satire. Companies, CEOs and headlines are jokes about wealth culture, never about real people or brands.
- **Institutions (fictional):** Jottonia Exchange (the "Jot-12"), Central Bank of Jottonia, Jottonian Securities Commission, the Treasury, the National Mint, Ministry of Statistics, the Penn Street trading district.

## 4. Core loop (vertical slice — implemented locally)
1. Become a citizen → display name + emblem → Citizen ID → **Ꞩ1,000,000** starting grant *(proposed)*.
2. Read the **Jottonia Times** (confirmed news, rumors, daily brief).
3. Research and trade on **Robin U** (market orders, long-only, cash-backed).
4. Collect dividends; watch prices move while away.
5. Buy possessions on **Jotazon**; equip them; gain fame.
6. Check **net worth** (Bank / Robin U) and **fame**.
7. Compare on the **Rich List**; climb before the Sunday cutoff.
8. At cutoff: archive, trophies, equal restart.

## 5. Competition & seasons
- **Round (A-015, supersedes weekly):** one calendar month, reset **00:00 on the 1st, America/Los_Angeles** — 12 rounds a year, announced in the Times 7 d / 3 d / 24 h / 1 h ahead. A **Top 100 All-Time BallerJottonians** board sums each citizen's Ꞩ gained/lost across every round. Timestamps stored in UTC; DST handled by a timezone-aware calculation (tested across the March and November 2026 transitions). The exact countdown is shown on the home screen.
- **At cutoff:** freeze the season; value all assets with the last pre-cutoff prices; archive rank, net worth, return, fame, trophies, top holdings and possessions; award trophies; start the next season with equal capital and **no carried financial advantage**.
- **Resets weekly:** cash, securities, debts (none yet), income-producing property (none yet), purchased prestige items.
- **Persists:** lifetime achievements, titles, historical results, Hall of Fame, non-economic cosmetics. Permanent rewards never generate income or alter starting capital.
- **Boards:** weekly net worth, weekly return, weekly fame; friend leagues (invite codes, share the global market — Phase 3); lifetime Hall of Fame (championships, records, achievements).
- **Late joiners** start with the standard grant at join time; returns are measured from join; no retroactive returns.

## 6. JotOS (UX & art direction)
- Original OS inspired by familiar smartphones — **not** an iOS clone. Portrait-first, responsive; desktop shows a centered phone with optional companion panels (Citizen Briefing, Jot-12 tape).
- **System:** status bar (clock, fictional *JotNet* signal and battery), notification center, widgets, app grid + dock, "Coming Soon" folder, app switcher, back / home / recents nav bar, banners, wallpapers, text scaling, reduced motion, safe-area insets.
- **Boot:** skippable splash (Orbit or Emerald art, or off) → title screen (navy & gold, CSS/SVG skyline) → onboarding.
- **Rules:** no fake permission prompts, no deceptive notifications; every alert reflects a real simulation event.
- **Look:** navy (#060a16 → #2a3a66) and gold (#f7e3a6 → #b08a36); Cinzel for civic lettering, Playfair Display for headlines, Inter for UI. Each app has its own palette (Robin U green-on-black, Times cream newsprint, Jotazon amber, Rich List gilt, Bank vault navy).

## 7. Apps
| App | ID | Status | Purpose |
|---|---|---|---|
| Robin U | `robinu` | MVP ✅ | Portfolio, buying power, watchlist, movers, search, stock detail & charts, order preview, market buy/sell, history, dividends |
| Bank of Jottonia | `bank` | MVP ✅ | Cash, net-worth breakdown, ledger statement with live audit. Transfers/savings/loans deferred |
| Jottonia Times | `times` | MVP ✅ | Timestamped stories by section; confirmed vs rumor vs denial labels; links to securities |
| Jotazon | `jotazon` | MVP ✅ | 20 luxury goods; price, fame, resale terms, ownership, condition; My Stuff with equip / sell |
| Rich List | `richlist` | MVP ✅ | Weekly boards (net worth / return / fame), friends preview, records, achievements, Hall of Fame archive |
| Citizen ID / Settings | `settings` | MVP ✅ | Profile, titles, wallpaper, text size, motion, splash, notifications, rules & help, privacy, demo tools |
| Jotheby's, Jot Motors, Jotbnb, Marina, Jotter, Messages | — | Locked teasers | **Not implemented** before MVP approval |
| JotPay, JotJobs, Jotstagram, Las Jegas, City Hall | — | Not registered | Later / optional; Las Jegas needs age & jurisdiction review |

## 8. Market (summary — details in `ECONOMY.md`)
12 original satirical companies for the slice (50 proposed at launch) across technology, energy, automotive, entertainment, finance, consumer, healthcare, industrial. Deterministic seeded simulation: market regime + sector factors + company fundamentals + scheduled earnings + random events + rumors + bounded noise + bounded order pressure, with circuit breakers. Transparent execution against a simulated liquidity provider (spread + size slippage + fee).

## 9. Luxury & fame (summary)
Possessions are status, not investments: they count toward net worth only at resale value, so buying one always costs leaderboard position. Fame is a separate score from owned possessions with diminishing duplicates. Owned ≠ equipped (equip is cosmetic).

## 10. Retention ethics
Daily market brief, weekly awards and fresh seasons drive voluntary return. **No** guilt streaks, misleading urgency or loss-aversion nagging. Quiet hours and per-type toggles from day one.

## 11. Out of scope (now)
Real money of any kind; tradable assets with real-world value; 3D world / character creator (separate future project); social features before moderation exists.

## 12. Open questions (see `DECISIONS.md` → *Proposed*)
Starting capital · reset day/time/zone · tick cadence · execution parameters · fame formula · possession valuation · account/auth method · hosting & budget · naming/rights.
