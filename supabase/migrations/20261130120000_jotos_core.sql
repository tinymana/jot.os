-- JotOS Phase 2 — core schema. Everything lives in the private `jotos` schema.
-- Clients never touch tables directly: all access goes through SECURITY DEFINER
-- functions named public.jotos_* (see the next migration). RLS is enabled with no
-- policies as defence in depth.

create schema if not exists jotos;
revoke all on schema jotos from public, anon, authenticated;

create table jotos.world (
  id smallint primary key default 1 check (id = 1),
  tick bigint not null,
  last_tick_at timestamptz not null,
  market jsonb not null,                 -- engine MarketState (trimmed history); includes hidden fields
  config jsonb not null,                 -- engine EconomyConfig
  earnings jsonb not null default '{}',  -- published calendar: ticker -> next earnings tick
  season_id text not null,
  updated_at timestamptz not null default now()
);

create table jotos.secrets (
  id smallint primary key default 1 check (id = 1),
  seed bigint,                           -- market seed: never returned to clients
  tick_secret text not null              -- shared secret between pg_cron and the tick worker
);
insert into jotos.secrets (tick_secret) values (encode(extensions.gen_random_bytes(24), 'hex'));

create table jotos.quotes (
  ticker text primary key,
  tick bigint not null,
  mid bigint not null check (mid > 0),
  bid bigint not null check (bid > 0),
  ask bigint not null check (ask > 0),
  spread_bps int not null,
  halted boolean not null default false,
  depth bigint not null check (depth > 0),
  day_open bigint not null,
  day_high bigint not null,
  day_low bigint not null
);

create table jotos.market_ticks (
  ticker text not null, tick bigint not null, at timestamptz not null, price bigint not null,
  primary key (ticker, tick)
);
create table jotos.candles (
  ticker text not null, tick bigint not null, at timestamptz not null,
  o bigint not null, h bigint not null, l bigint not null, c bigint not null,
  primary key (ticker, tick)
);
create table jotos.news (
  id text primary key, tick bigint not null, at timestamptz not null, article jsonb not null
);
create index on jotos.news (tick desc);

create table jotos.catalog (
  id text primary key, price bigint not null check (price > 0), fame int not null check (fame >= 0),
  resale_bps int not null check (resale_bps between 0 and 9999), max_per_player int not null, slot text
);
create table jotos.achievements (id text primary key, name text not null, description text not null, title text);

create table jotos.seasons (
  id text primary key, starts_at timestamptz not null, ends_at timestamptz not null,
  status text not null default 'active' check (status in ('active', 'closed')), closed_at timestamptz,
  check (ends_at > starts_at)
);

create sequence jotos.citizen_seq start 100001;
create table jotos.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 2 and 20),
  avatar jsonb not null,
  citizen_no text not null unique,
  active_title text,
  titles text[] not null default '{Citizen}',
  achievements jsonb not null default '{}',
  settings jsonb not null default '{}',
  watchlist text[] not null default '{GLDF,PXVT,VRMF}',
  read_articles text[] not null default '{}',
  tutorial jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create unique index profiles_name_unique on jotos.profiles (lower(display_name));

create table jotos.accounts (
  id uuid primary key default gen_random_uuid(),
  season_id text not null references jotos.seasons,
  profile_id uuid not null references jotos.profiles on delete cascade,
  joined_at timestamptz not null default now(),
  cash bigint not null default 0 check (cash >= 0),
  fame int not null default 0,
  dividends bigint not null default 0,
  trades int not null default 0,
  best_net_worth bigint not null default 0,
  best_return double precision not null default 0,
  unique (season_id, profile_id)
);

create table jotos.ledger_tx (
  id bigserial primary key, season_id text not null, account_id uuid references jotos.accounts on delete cascade,
  kind text not null, memo text not null, ref text, tick bigint not null, at timestamptz not null default now()
);
create index on jotos.ledger_tx (account_id, id desc);
create table jotos.ledger_entries (
  id bigserial primary key, tx_id bigint not null references jotos.ledger_tx on delete cascade,
  account text not null, amount bigint not null check (amount <> 0)
);
create index on jotos.ledger_entries (tx_id);

create table jotos.positions (
  account_id uuid not null references jotos.accounts on delete cascade, ticker text not null,
  qty bigint not null check (qty > 0), cost_basis bigint not null,
  primary key (account_id, ticker)
);
create table jotos.requests (
  account_id uuid not null references jotos.accounts on delete cascade, idem_key text not null,
  kind text not null, result jsonb not null, at timestamptz not null default now(),
  primary key (account_id, idem_key)
);
create table jotos.executions (
  id uuid primary key default gen_random_uuid(), account_id uuid not null references jotos.accounts on delete cascade,
  tick bigint not null, ticker text not null, side text not null check (side in ('buy', 'sell')),
  qty bigint not null, price bigint not null, gross bigint not null, fee bigint not null, net bigint not null,
  realized_pnl bigint, at timestamptz not null default now()
);
create index on jotos.executions (tick, ticker);
create index on jotos.executions (account_id, at desc);
create table jotos.inventory (
  id uuid primary key default gen_random_uuid(), account_id uuid not null references jotos.accounts on delete cascade,
  item_id text not null references jotos.catalog, price_paid bigint not null, fame_granted int not null,
  equipped boolean not null default false, purchased_tick bigint not null, purchased_at timestamptz not null default now()
);
create index on jotos.inventory (account_id);
create table jotos.equity (
  account_id uuid not null references jotos.accounts on delete cascade, at timestamptz not null, value bigint not null,
  primary key (account_id, at)
);
create table jotos.notifications (
  id bigserial primary key, profile_id uuid not null references jotos.profiles on delete cascade,
  kind text not null, title text not null, body text not null, link text, read boolean not null default false,
  at timestamptz not null default now()
);
create index on jotos.notifications (profile_id, id desc);
create table jotos.archive (
  season_id text not null, profile_id uuid not null references jotos.profiles on delete cascade, data jsonb not null,
  primary key (season_id, profile_id)
);
create table jotos.jobs (job_key text primary key, done_at timestamptz not null default now(), detail jsonb);

do $$
declare t record;
begin
  for t in select tablename from pg_tables where schemaname = 'jotos' loop
    execute format('alter table jotos.%I enable row level security', t.tablename);
    execute format('revoke all on jotos.%I from public, anon, authenticated', t.tablename);
  end loop;
end $$;

-- ---------------------------------------------------------------- helpers

-- amount * bps / 10000, rounded half away from zero (matches engine applyBps)
create function jotos.bps(p_amount bigint, p_bps int) returns bigint
language sql immutable set search_path = '' as $$
  select (sign(p_amount) * round(abs(p_amount)::numeric * p_bps / 10000))::bigint
$$;

-- Post a balanced double-entry transaction. Citizen cash accounts are 'cash:<account uuid>'
-- and are mirrored in jotos.accounts.cash (CHECK cash >= 0 rejects overdrafts).
create function jotos.post(p_season text, p_account uuid, p_kind text, p_memo text, p_ref text, p_tick bigint, p_entries jsonb)
returns bigint language plpgsql set search_path = '' as $$
declare v_sum numeric; v_tx bigint;
begin
  select coalesce(sum((x->>'amount')::bigint), 0) into v_sum from jsonb_array_elements(p_entries) x;
  if v_sum <> 0 then raise exception 'unbalanced ledger transaction (%)', v_sum; end if;
  insert into jotos.ledger_tx (season_id, account_id, kind, memo, ref, tick)
    values (p_season, p_account, p_kind, p_memo, p_ref, p_tick) returning id into v_tx;
  insert into jotos.ledger_entries (tx_id, account, amount)
    select v_tx, x->>'account', (x->>'amount')::bigint from jsonb_array_elements(p_entries) x where (x->>'amount')::bigint <> 0;
  update jotos.accounts a set cash = a.cash + d.amt
    from (select substr(x->>'account', 6)::uuid as id, sum((x->>'amount')::bigint) as amt
          from jsonb_array_elements(p_entries) x where x->>'account' like 'cash:%' group by 1) d
    where a.id = d.id;
  return v_tx;
end $$;

create function jotos.notify(p_profile uuid, p_kind text, p_title text, p_body text, p_link text)
returns void language sql set search_path = '' as $$
  insert into jotos.notifications (profile_id, kind, title, body, link) values (p_profile, p_kind, p_title, p_body, p_link);
$$;

create function jotos.unlock(p_profile uuid, p_id text) returns void
language plpgsql set search_path = '' as $$
declare v_a jotos.achievements%rowtype;
begin
  select * into v_a from jotos.achievements where id = p_id;
  if not found then return; end if;
  update jotos.profiles
     set achievements = achievements || jsonb_build_object(p_id, (extract(epoch from now()) * 1000)::bigint),
         titles = case when v_a.title is not null and not (v_a.title = any (titles)) then titles || v_a.title else titles end
   where id = p_profile and not (achievements ? p_id);
  if found then
    perform jotos.notify(p_profile, 'achievement', 'Achievement: ' || v_a.name, v_a.description, '/app/settings');
  end if;
end $$;

create function jotos.net_worth(p_account uuid) returns bigint
language sql stable set search_path = '' as $$
  select a.cash
       + coalesce((select sum(p.qty * q.mid) from jotos.positions p join jotos.quotes q on q.ticker = p.ticker where p.account_id = a.id), 0)
       + coalesce((select sum(jotos.bps(i.price_paid, c.resale_bps)) from jotos.inventory i join jotos.catalog c on c.id = i.item_id where i.account_id = a.id), 0)
  from jotos.accounts a where a.id = p_account
$$;

-- Find or create the citizen's account for the current season (late joiners start with the standard grant now).
create function jotos.ensure_account(p_profile uuid) returns uuid
language plpgsql set search_path = '' as $$
declare v_season text; v_tick bigint; v_cash bigint; v_id uuid;
begin
  select season_id, tick, (config->>'startingCash')::bigint into v_season, v_tick, v_cash from jotos.world where id = 1;
  if v_season is null then raise exception 'market_not_ready'; end if;
  select id into v_id from jotos.accounts where season_id = v_season and profile_id = p_profile;
  if found then return v_id; end if;
  insert into jotos.accounts (season_id, profile_id, best_net_worth) values (v_season, p_profile, v_cash)
    on conflict (season_id, profile_id) do nothing returning id into v_id;
  if v_id is null then
    select id into v_id from jotos.accounts where season_id = v_season and profile_id = p_profile;
    return v_id;
  end if;
  perform jotos.post(v_season, v_id, 'grant', 'Season ' || v_season || ' starting grant', null, v_tick,
    jsonb_build_array(jsonb_build_object('account', 'sys:treasury', 'amount', -v_cash),
                      jsonb_build_object('account', 'cash:' || v_id, 'amount', v_cash)));
  insert into jotos.equity (account_id, at, value) values (v_id, now(), v_cash) on conflict do nothing;
  return v_id;
end $$;

-- Record a net-worth sample and personal bests; unlocks the +10% achievement.
create function jotos.sample_equity(p_account uuid) returns void
language plpgsql set search_path = '' as $$
declare v_nw bigint; v_start bigint; v_profile uuid;
begin
  v_nw := jotos.net_worth(p_account);
  select (config->>'startingCash')::bigint into v_start from jotos.world where id = 1;
  insert into jotos.equity (account_id, at, value) values (p_account, now(), v_nw)
    on conflict (account_id, at) do update set value = excluded.value;
  update jotos.accounts set best_net_worth = greatest(best_net_worth, v_nw),
         best_return = greatest(best_return, v_nw::double precision / v_start - 1)
   where id = p_account returning profile_id into v_profile;
  if v_nw::numeric / v_start - 1 >= 0.1 then perform jotos.unlock(v_profile, 'up10'); end if;
end $$;

-- Ledger audit for one account: journal-derived cash equals the cached balance and every tx balances.
create function jotos.audit(p_account uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'ok', (select coalesce(sum(e.amount), 0) from jotos.ledger_entries e where e.account = 'cash:' || p_account)
          = (select cash from jotos.accounts where id = p_account)
      and not exists (select 1 from jotos.ledger_tx t join jotos.ledger_entries e on e.tx_id = t.id
                      where t.account_id = p_account group by t.id having sum(e.amount) <> 0),
    'journal', (select coalesce(sum(e.amount), 0) from jotos.ledger_entries e where e.account = 'cash:' || p_account),
    'cached', (select cash from jotos.accounts where id = p_account))
$$;
