# Operations runbook (JotOS backend)

Backend: Supabase project `tiny-mana-jams`, private schema `jotos`. Never touch other schemas.

## Health
- `POST /rest/v1/rpc/jotos_health` (publishable key) → `{ ok, tick, lagSeconds, round, roundEndsAt, listed, economy, lastBackupAt }`. `ok` is false if no market tick in 5 minutes.
- GitHub Actions **Market watchdog** (`.github/workflows/watchdog.yml`) calls it hourly and fails (GitHub emails the owner) if the market stalls or backups are older than 36 h. Scheduled runs only fire once the workflow is on `main`.
- Edge Function logs: Supabase → Edge Functions → `jotos-tick` → Logs. Cron: `select * from cron.job_run_details order by start_time desc limit 20;`

## The market stopped ticking
1. Check `cron.job_run_details` for `jotos-tick` errors and the Edge Function logs.
2. If the project was **paused** (free tier pauses inactive projects), restore it in the dashboard; the worker catches up automatically (bounded per run, the market "sleeps" beyond 14 days).
3. A bad worker deploy: redeploy `jotos-tick` pinned to the last good commit SHA (see DECISIONS P-021).

## Backups
- `jotos.backup_snapshot()` runs nightly at 10:17 UTC (`jotos-backup` cron) and keeps 14 days in `jotos.backups`: profiles, seasons, accounts, positions, inventory, archive, awards, VIP lists, alerts, executions and the ledger. Market data is not backed up — it is reproducible from the seed and the tick log.
- Take one manually before risky migrations: `select jotos.backup_snapshot();`
- Restore a single citizen's row, e.g.: `select x from jotos.backups b, jsonb_array_elements(b.data->'accounts') x where b.id = <id> and x->>'profile_id' = '<uuid>';` then re-insert with `jsonb_populate_record`.
- These backups live in the same database: they protect against bugs and bad migrations, **not** against losing the project. Off-site copies need a database credential stored as a GitHub secret (not set up — needs approval).

## Round reset (1st of each month, 00:00 Los Angeles)
- Rehearsed on 2026-11-30 against live data in a rolled-back transaction: reset took 35 ms; idempotent (second call refused); honours awarded; archive and All-Time updated; accounts are re-created for the new round on each citizen's next visit.
- Times notices go out 7 d / 3 d / 24 h / 1 h before; the 24 h notification follows each citizen's setting.

## Load
- Rolled-back load test, 2026-11-30: 50 citizens × 10 orders: 500/500 filled, 3.3 ms per order, 2.5 ms per citizen load, leaderboard 7 ms, All-Time 8 ms. Worker ≈ 0.7–1.5 s per tick with 1,000 companies.

## Beta feedback
- Players send feedback from Citizen ID → Friends Beta → Send feedback. Read it in Supabase → Table Editor → schema `jotos` → `feedback` (newest first: `select at, kind, body, context from jotos.feedback order by at desc;`). Mark handled rows by setting `status`.
- Rate limits: 5 per citizen per hour; 60 per hour from the offline demo overall.

## Passcodes
- Sign-in is email + 6-digit passcode (Supabase password). "Confirm email" must be **off** (Authentication → Sign In / Providers → Email).
- Reset a forgotten passcode: `update auth.users set encrypted_password = extensions.crypt('<6 digits>', extensions.gen_salt('bf')) where email = '<email>';` then tell the player to change it in Citizen ID.
