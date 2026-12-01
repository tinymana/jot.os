-- JotOS: limit and stop orders (good until the round ends), evaluated every tick.

create table if not exists jotos.limit_orders (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references jotos.profiles (id) on delete cascade,
  season_id text not null,
  ticker text not null,
  side text not null check (side in ('buy', 'sell')),
  kind text not null check (kind in ('limit', 'stop')),
  qty bigint not null check (qty > 0),
  price bigint not null check (price > 0),
  status text not null default 'open' check (status in ('open', 'filled', 'cancelled')),
  note text,
  created_at timestamptz not null default now(),
  closed_at timestamptz,
  check (not (kind = 'stop' and side = 'buy'))
);
alter table jotos.limit_orders enable row level security;
create index if not exists limit_orders_open_idx on jotos.limit_orders (season_id, ticker) where status = 'open';
create index if not exists limit_orders_profile_idx on jotos.limit_orders (profile_id, status);

-- Internal executor: the exact jotos_place_order logic for a given citizen, with an optional price limit.
do $$
declare v_def text; v_new text;
begin
  select pg_get_functiondef('public.jotos_place_order(text,text,bigint,text,bigint)'::regprocedure) into v_def;
  v_new := replace(v_def, 'CREATE OR REPLACE FUNCTION public.jotos_place_order(p_ticker text, p_side text, p_qty bigint, p_key text, p_expected_tick bigint)',
                          'CREATE OR REPLACE FUNCTION jotos.execute_order(p_uid uuid, p_ticker text, p_side text, p_qty bigint, p_key text, p_expected_tick bigint, p_limit bigint DEFAULT NULL::bigint)');
  v_new := replace(v_new, 'SECURITY DEFINER', '');
  v_new := replace(v_new, 'v_uid uuid := auth.uid();', 'v_uid uuid := p_uid;');
  v_new := replace(v_new, '  v_gross := v_price * p_qty;',
    '  if p_limit is not null and ((p_side = ''buy'' and v_price > p_limit) or (p_side = ''sell'' and v_price < p_limit)) then' || chr(10) ||
    '    return jsonb_build_object(''ok'', false, ''error'', ''limit_not_met'');' || chr(10) || '  end if;' || chr(10) ||
    '  v_gross := v_price * p_qty;');
  if position('jotos.execute_order' in v_new) = 0 or position('v_uid uuid := p_uid;' in v_new) = 0 or position('limit_not_met' in v_new) = 0 then
    raise exception 'execute_order transform did not apply';
  end if;
  execute v_new;
end $$;

create or replace function public.jotos_add_limit_order(p_ticker text, p_side text, p_kind text, p_qty bigint, p_price bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_acc uuid; v_season text; v_id uuid;
begin
  if v_uid is null or not exists (select 1 from jotos.profiles where id = v_uid) then return jsonb_build_object('ok', false, 'error', 'no_citizen'); end if;
  if not exists (select 1 from jotos.quotes where ticker = p_ticker) then return jsonb_build_object('ok', false, 'error', 'unknown_ticker'); end if;
  if p_side not in ('buy', 'sell') or p_kind not in ('limit', 'stop') then return jsonb_build_object('ok', false, 'error', 'invalid'); end if;
  if p_kind = 'stop' and p_side = 'buy' then return jsonb_build_object('ok', false, 'error', 'stop_buy'); end if;
  if p_price is null or p_price <= 0 then return jsonb_build_object('ok', false, 'error', 'invalid_price'); end if;
  if p_qty is null or p_qty < 1 or p_qty > (select (config->>'maxSharesPerOrder')::bigint from jotos.world where id = 1) then
    return jsonb_build_object('ok', false, 'error', 'invalid_quantity');
  end if;
  v_acc := jotos.ensure_account(v_uid);
  select season_id into v_season from jotos.world where id = 1;
  if p_side = 'sell' and not exists (select 1 from jotos.positions where account_id = v_acc and ticker = p_ticker) then
    return jsonb_build_object('ok', false, 'error', 'no_shares');
  end if;
  if (select count(*) from jotos.limit_orders where profile_id = v_uid and season_id = v_season and status = 'open') >= 20 then
    return jsonb_build_object('ok', false, 'error', 'too_many');
  end if;
  insert into jotos.limit_orders (profile_id, season_id, ticker, side, kind, qty, price) values (v_uid, v_season, p_ticker, p_side, p_kind, p_qty, p_price)
    returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

create or replace function public.jotos_cancel_limit_order(p_id uuid) returns jsonb language sql security definer set search_path = '' as $$
  update jotos.limit_orders set status = 'cancelled', note = 'cancelled by citizen', closed_at = now()
  where id = p_id and profile_id = auth.uid() and status = 'open'
  returning jsonb_build_object('ok', true)
$$;

create or replace function public.jotos_my_orders() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'ticker', o.ticker, 'side', o.side, 'kind', o.kind, 'qty', o.qty, 'price', o.price,
                                               'createdAt', (extract(epoch from o.created_at) * 1000)::bigint) order by o.created_at), '[]')
  from jotos.limit_orders o join jotos.world w on w.id = 1 and w.season_id = o.season_id
  where o.profile_id = auth.uid() and o.status = 'open'
$$;

-- Every tick: fill or cancel triggered orders (limits never fill worse than their price).
create or replace function jotos.check_limit_orders(p_season text) returns void language plpgsql set search_path = '' as $$
declare o record; r jsonb; v_tick bigint; v_reason text;
begin
  select tick into v_tick from jotos.world where id = 1;
  for o in
    select lo.*, q.bid, q.ask from jotos.limit_orders lo join jotos.quotes q on q.ticker = lo.ticker
    where lo.season_id = p_season and lo.status = 'open' and not q.halted
      and ((lo.kind = 'stop' and q.bid <= lo.price) or (lo.kind = 'limit' and lo.side = 'buy' and q.ask <= lo.price)
           or (lo.kind = 'limit' and lo.side = 'sell' and q.bid >= lo.price))
    order by lo.created_at
    limit 500
  loop
    r := jotos.execute_order(o.profile_id, o.ticker, o.side, o.qty, 'lo:' || o.id, v_tick, case when o.kind = 'limit' then o.price end);
    if (r->>'ok')::boolean then
      update jotos.limit_orders set status = 'filled', closed_at = now() where id = o.id;
    elsif r->>'error' in ('insufficient_funds', 'insufficient_shares', 'too_large', 'proceeds_below_fee', 'invalid_quantity', 'no_citizen') then
      v_reason := case r->>'error' when 'insufficient_funds' then 'not enough buying power' when 'insufficient_shares' then 'you no longer hold enough shares'
                    when 'too_large' then 'the order is too large for the market' when 'proceeds_below_fee' then 'the sale would not cover the fee' else 'it could not be filled' end;
      update jotos.limit_orders set status = 'cancelled', note = r->>'error', closed_at = now() where id = o.id;
      perform jotos.notify(o.profile_id, 'alert', initcap(o.kind) || ' order cancelled: ' || o.ticker, 'It triggered, but ' || v_reason || '.', '/app/robinu/stock/' || o.ticker);
    end if; -- limit_not_met / rate_limited / halted: stay open, try next tick
  end loop;
end $$;

do $$
declare v_def text; v_new text;
begin
  select pg_get_functiondef('jotos.after_tick(text)'::regprocedure) into v_def;
  if position('check_limit_orders' in v_def) = 0 then
    v_new := replace(v_def, '  if (select tick from jotos.world where id = 1) % 15 = 0 then perform jotos.rank_alerts(p_season); end if;',
      '  perform jotos.check_limit_orders(p_season);' || chr(10) ||
      '  if (select tick from jotos.world where id = 1) % 15 = 0 then perform jotos.rank_alerts(p_season); end if;');
    if v_new = v_def then raise exception 'after_tick patch did not apply'; end if;
    execute v_new;
  end if;
end $$;

-- Backups include standing orders.
do $$
declare v_def text; v_new text;
begin
  select pg_get_functiondef('jotos.backup_snapshot()'::regprocedure) into v_def;
  if position('limit_orders' in v_def) = 0 then
    v_new := replace(v_def, '''feedback'']', '''feedback'',''limit_orders'']');
    if v_new = v_def then raise exception 'backup patch did not apply'; end if;
    execute v_new;
  end if;
end $$;

revoke all on function public.jotos_add_limit_order(text, text, text, bigint, bigint), public.jotos_cancel_limit_order(uuid), public.jotos_my_orders() from public;
grant execute on function public.jotos_add_limit_order(text, text, text, bigint, bigint), public.jotos_cancel_limit_order(uuid), public.jotos_my_orders() to authenticated;
revoke execute on all functions in schema jotos from public, anon, authenticated;
