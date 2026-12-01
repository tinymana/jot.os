# CLAUDE.md — engineering instructions for JotOS

You are working on **JotOS**, a Tiny Mana Studios game. The creative director approves major design decisions.

## Read first
`BIBLE.md` (product), `ECONOMY.md` (rules & numbers), `DECISIONS.md` (approved / proposed / rejected), `ARCHITECTURE.md`, `ROADMAP.md`.

## Hard rules
- **Never silently change an approved rule.** Propose changes in `DECISIONS.md`; ask before locking consequential economic rules.
- No real money, wagering, cash-out, pay-to-win, or assets with real-world value.
- Money is **integer minor units** (`Minor`, 1 Ꞩ = 100). Never floats for money. All money moves through `postTx` (balanced double-entry).
- `src/engine` stays **pure**: no React/DOM, no `Date.now()`, no `Math.random()` (a test enforces this). Time and seed are parameters; randomness uses `rng.ts` streams.
- Server-authoritative thinking even locally: validate everything, never trust client prices/timestamps, use idempotency keys and `expectedTick`.
- Tunable numbers live in `src/engine/config.ts` and are mirrored in `ECONOMY.md`. Bump `ECONOMY_VERSION` when behaviour changes.
- Do not fabricate market history; warm up by running the simulation.
- Don't copy proprietary code, graphics, exact interfaces or protected branding. Keep names provisional. Record every asset in `ASSET_MANIFEST.md`.
- No deployment, paid services or destructive migrations without approval. Never commit secrets.
- Apps in the registry marked `later` must not be implemented before MVP approval.
- Don't represent placeholders as finished systems; label demo-only behaviour (e.g. demo rivals, demo tools).

## Commands
- `npm run dev` → site at `/`, game at `/play/`
- `npm test` (Vitest) · `npm run typecheck` · `npm run build`
- `npm run e2e` (after `npm run build`; uses pre-installed Playwright Chromium) → `screenshots/`
- `npm run balance -- 200` → strategy report
- `npm run build:worker` → bundle the `jotos-tick` Edge Function; `node scripts/e2e-online.mjs` → online E2E (see docs/TESTING.md)
- Backend: Supabase project `tiny-mana-jams`, schema `jotos`. Never touch other schemas there (aussie8, fnd, typlympics, public tables). Migrations go in `supabase/migrations/` and must match what is applied.

## Conventions
- TypeScript strict. React function components. Read state via `useGame().state`; change it only through `useGame().actions` (local engine or server RPC — never mutate state directly in apps).
- New app: add to `src/os/registry.tsx` (stable id = route segment), lazy component in `src/apps/`, palette via CSS vars `--app-*`, and a `statusBg`.
- Accessibility: real buttons, labelled dialogs, focus on open, Escape to close/back, `aria-label` summaries for charts, respect text scale and reduced motion.
- Dev notes: add `devlog/YYYY-MM-DD-slug.md` with front-matter; it appears on the website automatically.
- Keep docs in sync with code in the same change; update `CHANGELOG.md`.
- At each milestone report: files changed, features, tests actually run + results, how to run, known defects, decisions made without approval, blockers, next milestone.
