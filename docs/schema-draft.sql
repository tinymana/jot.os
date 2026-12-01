-- JotOS — PROPOSED Postgres schema for Phase 2 (Supabase).
-- DRAFT FOR REVIEW. Not a migration. Do not apply without approval.
-- Money columns are BIGINT minor units (1 Penn = 100). All timestamps are timestamptz (UTC).

create table profiles (
  id uuid primary key references auth.users on delete cascade,
  display_name text not null unique check (char_length(display_name) between 2 and 20),
  avatar jsonb not null default '{}',
  active_title text,
  created_at timestamptz not null default now()
);

create table seasons (
  id text primary key,                         -- e.g. S2026-11-29
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null check (status in ('active','settling','closed')),
  economy_version text not null,
  check (ends_at > starts_at)
);

create table season_accounts (
  id uuid primary key default gen_random_uuid(),
  season_id text not null references seasons,
  profile_id uuid not null references profiles,
  joined_at timestamptz not null default now(),
  fame integer not null default 0,
  unique (season_id, profile_id)
);

create table ledger_transactions (
  id bigserial primary key,
  season_id text not null references seasons,
  kind text not null,
  memo text not null,
  ref text,
  tick bigint not null,
  created_at timestamptz not null default now()
);

create table ledger_entries (
  id bigserial primary key,
  tx_id bigint not null references ledger_transactions on delete restrict,
  account text not null,                       -- 'cash:<season_account_id>' | 'sys:*'
  amount bigint not null check (amount <> 0)
);
create index on ledger_entries (account);
-- Invariant enforced by a deferred constraint trigger: sum(amount) per tx_id = 0,
-- and cash:* balances never negative (checked inside the RPC under row lock).

create table companies (
  id text primary key, ticker text not null unique, name text not null, sector text not null,
  profile jsonb not null, shares_outstanding bigint not null, liquidity_depth bigint not null,
  params jsonb not null, active boolean not null default true
);

create table market_ticks (
  tick bigint not null, company_id text not null references companies,
  at timestamptz not null, price bigint not null check (price > 0), halted boolean not null default false,
  primary key (tick, company_id)
);
create table candles (
  company_id text not null references companies, bucket text not null,  -- '15t','1h','1d'
  starts_at timestamptz not null, o bigint, h bigint, l bigint, c bigint, volume bigint default 0,
  primary key (company_id, bucket, starts_at)
);
create table market_events (
  id text primary key, tick bigint not null, at timestamptz not null, kind text not null,
  company_id text references companies, sector text, relates_to text, data jsonb
);  -- realised events only; future events never stored client-readable
create table news_articles (
  id text primary key, event_id text references market_events, at timestamptz not null,
  label text not null, section text not null, headline text not null, dek text, body jsonb not null,
  tickers text[] not null default '{}', major boolean not null default false
);
create index on news_articles (at desc);

create table orders (
  id uuid primary key default gen_random_uuid(),
  season_account_id uuid not null references season_accounts,
  idempotency_key text not null, company_id text not null references companies,
  side text not null check (side in ('buy','sell')), qty bigint not null check (qty > 0),
  expected_tick bigint not null, status text not null check (status in ('filled','rejected')),
  reject_reason text, created_at timestamptz not null default now(),
  unique (season_account_id, idempotency_key)
);
create table executions (
  id uuid primary key default gen_random_uuid(), order_id uuid not null unique references orders,
  tick bigint not null, price bigint not null, gross bigint not null, fee bigint not null, net bigint not null,
  ledger_tx_id bigint not null references ledger_transactions, created_at timestamptz not null default now()
);
create table positions (
  season_account_id uuid not null references season_accounts, company_id text not null references companies,
  qty bigint not null check (qty >= 0), cost_basis bigint not null,
  primary key (season_account_id, company_id)
);
create table watchlists (profile_id uuid references profiles, company_id text references companies, primary key (profile_id, company_id));

create table catalog_items (
  id text primary key, name text not null, category text not null, description text not null,
  price bigint not null, resale_bps integer not null check (resale_bps between 0 and 9999),
  fame integer not null, rarity text not null, max_per_player integer not null, slot text, art text,
  available boolean not null default true
);
create table inventory (
  id uuid primary key default gen_random_uuid(), season_account_id uuid not null references season_accounts,
  item_id text not null references catalog_items, price_paid bigint not null, fame_granted integer not null,
  purchased_at timestamptz not null default now(), sold_at timestamptz
);
create table equipped_items (season_account_id uuid references season_accounts, slot text, inventory_id uuid references inventory, primary key (season_account_id, slot));
create table fame_events (id bigserial primary key, season_account_id uuid references season_accounts, delta integer not null, reason text, at timestamptz default now());

create table leaderboard_snapshots (
  season_id text references seasons, profile_id uuid references profiles, metric text, rank integer,
  value numeric, taken_at timestamptz, final boolean default false,
  primary key (season_id, profile_id, metric, taken_at)
);
create table achievements (id text primary key, name text, description text, title text);
create table player_achievements (profile_id uuid references profiles, achievement_id text references achievements, unlocked_at timestamptz default now(), primary key (profile_id, achievement_id));

create table friend_leagues (id uuid primary key default gen_random_uuid(), name text not null, invite_code text not null unique, owner_id uuid references profiles, created_at timestamptz default now());
create table league_memberships (league_id uuid references friend_leagues, profile_id uuid references profiles, joined_at timestamptz default now(), primary key (league_id, profile_id));

create table notification_preferences (profile_id uuid primary key references profiles, prefs jsonb not null default '{}', quiet_start time, quiet_end time);
create table notifications (id bigserial primary key, profile_id uuid references profiles, kind text, title text, body text, link text, read_at timestamptz, created_at timestamptz default now());
create index on notifications (profile_id, created_at desc);

create table simulation_jobs (
  job_key text primary key,                    -- 'tick:12345', 'rollover:S2026-11-29'
  status text not null check (status in ('running','done','failed')),
  started_at timestamptz default now(), finished_at timestamptz, detail jsonb
);
create table audit_events (id bigserial primary key, actor uuid, action text, detail jsonb, at timestamptz default now());

-- RLS (sketch): enable on every table; citizens may SELECT their own season_accounts/positions/
-- inventory/notifications/ledger entries; public SELECT on companies, market_ticks, candles,
-- news_articles, catalog_items, leaderboard_snapshots. No client INSERT/UPDATE/DELETE on economic
-- tables — only SECURITY DEFINER RPCs: place_order, buy_item, sell_item, equip_item, mark_read.
