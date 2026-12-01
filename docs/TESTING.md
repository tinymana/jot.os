# Testing JotOS

| Command | What it covers |
|---|---|
| `npm test` | 61 Vitest tests: engine (determinism, order math, idempotency, ledger, seasons/DST, store/fame), balance smoke, purity, **server worker parity** with the engine |
| `npm run build && npm run e2e` | Offline demo in Chromium (phone + desktop) and the website; screenshots in `screenshots/` |
| `npm run build && node scripts/e2e-online.mjs` | **Online**: two guest citizens in the live shared market (onboarding, trade, purchase, Rich List, server ledger audit, VIP List create/join via pass link, price alert). Clean up afterwards: `delete from auth.users where is_anonymous and id in (select id from jotos.profiles where display_name like 'Online %')` |
| `npm run balance -- 200` | Strategy report over simulated seasons |

## Online E2E setup
The online test signs in with email + password to skip email delivery. Create two throwaway users in the Supabase SQL editor
(see the session notes in `CHANGELOG.md` / Phase 2 report for the exact SQL), then run:

```bash
JOTOS_E2E_A="a@example.invalid:password" JOTOS_E2E_B="b@example.invalid:password" node scripts/e2e-online.mjs
```
Delete the users afterwards (`delete from auth.users where email like 'jotos-e2e-%'` — this cascades to their JotOS data).
Behind an HTTPS proxy, run with `NODE_USE_ENV_PROXY=1`; the script passes the proxy to Chromium.

## Server-side checks (SQL)
Destructive scenarios (dividends, news alerts, season rollover) are exercised inside a `do $$ … raise exception 'TEST_RESULT %' … $$` block
so every change is rolled back. See ARCHITECTURE.md → Testing.

## Mobile & browser compatibility
- `npm run build && npm run e2e:mobile` runs the game on emulated iPhone SE, iPhone 14, iPhone 14 Pro Max, Pixel 7, Galaxy S9+ and iPad Mini (Chromium device emulation): no sideways scrolling, buttons on screen, swipe-to-unlock, passcode keypad, a real swipe-up purchase, every app. Screenshots in `screenshots/mobile/`.
- It does **not** run Safari's WebKit engine or Firefox (only Chromium is installed here). Compatibility is handled in code: `100vh` fallbacks before `100dvh`, `-webkit-backdrop-filter`, fallbacks before `color-mix`, 16px form fields on touch screens (stops iOS zoom), `focus({ preventScroll })` for dialogs, safe-area insets, Vite's default browser target (Safari 14+, Chrome/Edge/Firefox from 2020+). A 15-minute check on a real iPhone (Safari) and Android (Chrome) is still recommended before inviting friends.
- Home-screen install: Apple touch icon, web manifest and app-mode tags are included (Share → Add to Home Screen on iPhone; ⋮ → Install app / Add to Home screen on Android).

## Founding a company (live)

`npm run build && TICK=ZZRQ CONAME="Zzyx Check Co" node scripts/repro-found.mjs` founds a company with a guest citizen on the **live** server. It checks the listing screen and Back to Robin U, and prints any page errors. Use a fresh ticker and name each run. Afterwards, delete the test company and citizen: remove rows for the ticker from `news` (match on article text), `notifications`, `candles`, `company_actions`, `limit_orders`, `market_ticks`, `positions`, `price_alerts`, `quotes`, `rumors` and `player_companies`. Then run `delete from auth.users where is_anonymous and id in (select id from jotos.profiles where display_name like 'Online Repro%')`.
