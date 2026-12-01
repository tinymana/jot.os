-- JotOS Phase 3: friend leagues, server-side price alerts, 24h season reminder, rate limits.
-- Functions below are re-created from the earlier migrations with the Phase 3 additions applied.

create table jotos.leagues (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 3 and 30),
  invite_code text not null unique,
  owner_id uuid references jotos.profiles on delete set null,
  created_at timestamptz not null default now()
);
create table jotos.league_members (
  league_id uuid not null references jotos.leagues on delete cascade,
  profile_id uuid not null references jotos.profiles on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (league_id, profile_id)
);
create index on jotos.league_members (profile_id);

create table jotos.price_alerts (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references jotos.profiles on delete cascade,
  ticker text not null,
  op text not null check (op in ('above', 'below')),
  price bigint not null check (price > 0),
  created_at timestamptz not null default now()
);
create index on jotos.price_alerts (ticker);

alter table jotos.leagues enable row level security;
alter table jotos.league_members enable row level security;
alter table jotos.price_alerts enable row level security;
revoke all on jotos.leagues, jotos.league_members, jotos.price_alerts from public, anon, authenticated;

-- 6-character invite codes from an unambiguous alphabet (no 0/O, 1/I/L).
create function jotos.new_invite_code() returns text language plpgsql volatile set search_path = '' as $$
declare v_alpha text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; v_code text; b bytea;
begin
  loop
    b := extensions.gen_random_bytes(6);
    v_code := '';
    for i in 0..5 loop v_code := v_code || substr(v_alpha, (get_byte(b, i) % 31) + 1, 1); end loop;
    exit when not exists (select 1 from jotos.leagues where invite_code = v_code);
  end loop;
  return v_code;
end $$;

-- Runs inside jotos_worker_apply after market data is written.
create function jotos.after_tick(p_season text) returns void language plpgsql set search_path = '' as $$
begin
  -- one-shot price alerts
  with hit as (
    delete from jotos.price_alerts a using jotos.quotes q
    where q.ticker = a.ticker and ((a.op = 'above' and q.mid >= a.price) or (a.op = 'below' and q.mid <= a.price))
    returning a.profile_id, a.ticker, a.op, a.price, q.mid)
  insert into jotos.notifications (profile_id, kind, title, body, link)
  select profile_id, 'alert',
         format('Price alert: %s %s P%s', ticker, case op when 'above' then '≥' else '≤' end, to_char(price / 100.0, 'FM999,999,990.00')),
         format('%s is now P%s.', ticker, to_char(mid / 100.0, 'FM999,999,990.00')),
         '/app/robinu/stock/' || ticker
  from hit;

  -- a single factual reminder 24 hours before the cutoff
  if exists (select 1 from jotos.seasons s where s.id = p_season and s.ends_at > now() and s.ends_at - now() <= interval '24 hours') then
    insert into jotos.jobs (job_key) values ('remind:' || p_season) on conflict do nothing;
    if found then
      insert into jotos.notifications (profile_id, kind, title, body, link)
      select a.profile_id, 'season', 'Season ends in 24 hours',
             'Sunday at midnight (Los Angeles time) the week is archived and everyone starts fresh.', '/app/richlist'
      from jotos.accounts a join jotos.profiles p on p.id = a.profile_id
      where a.season_id = p_season and coalesce((p.settings->>'notifySeason')::boolean, true);
    end if;
  end if;
end $$;

-- ---------------------------------------------------------------- price alerts
create function public.jotos_add_alert(p_ticker text, p_op text, p_price bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null or not exists (select 1 from jotos.profiles where id = v_uid) then return jsonb_build_object('ok', false, 'error', 'no_citizen'); end if;
  if not exists (select 1 from jotos.quotes where ticker = p_ticker) then return jsonb_build_object('ok', false, 'error', 'unknown_ticker'); end if;
  if p_op not in ('above', 'below') or p_price is null or p_price <= 0 then return jsonb_build_object('ok', false, 'error', 'invalid_price'); end if;
  if (select count(*) from jotos.price_alerts where profile_id = v_uid) >= 10 then return jsonb_build_object('ok', false, 'error', 'too_many'); end if;
  insert into jotos.price_alerts (profile_id, ticker, op, price) values (v_uid, p_ticker, p_op, p_price);
  return jsonb_build_object('ok', true);
end $$;

create function public.jotos_remove_alert(p_id uuid)
returns void language sql security definer set search_path = '' as $$
  delete from jotos.price_alerts where id = p_id and profile_id = auth.uid();
$$;

-- ---------------------------------------------------------------- friend leagues
create function jotos.league_json(p_league uuid, p_viewer uuid) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'id', l.id, 'name', l.name, 'inviteCode', l.invite_code, 'isOwner', l.owner_id = p_viewer,
    'members', (select coalesce(jsonb_agg(m order by (m->>'netWorth')::bigint desc), '[]') from (
      select jsonb_build_object('id', p.id, 'name', p.display_name, 'avatar', p.avatar, 'title', p.active_title,
               'isPlayer', p.id = p_viewer, 'isDemo', false, 'playing', a.id is not null,
               'netWorth', coalesce(jotos.net_worth(a.id), (w.config->>'startingCash')::bigint),
               'returnPct', coalesce(jotos.net_worth(a.id), (w.config->>'startingCash')::bigint)::double precision / (w.config->>'startingCash')::bigint - 1,
               'fame', coalesce(a.fame, 0)) m
      from jotos.league_members lm join jotos.profiles p on p.id = lm.profile_id
      cross join jotos.world w
      left join jotos.accounts a on a.profile_id = p.id and a.season_id = w.season_id
      where lm.league_id = l.id and w.id = 1) x))
  from jotos.leagues l where l.id = p_league
$$;

create function public.jotos_my_leagues()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jotos.league_json(lm.league_id, auth.uid()) order by lm.joined_at), '[]')
  from jotos.league_members lm where lm.profile_id = auth.uid()
$$;

create function public.jotos_create_league(p_name text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_name text := jotos.clean_name(p_name); v_id uuid;
begin
  if v_uid is null or not exists (select 1 from jotos.profiles where id = v_uid) then return jsonb_build_object('ok', false, 'error', 'no_citizen'); end if;
  if v_name is null or char_length(v_name) not between 3 and 30 then return jsonb_build_object('ok', false, 'error', 'invalid_name'); end if;
  if (select count(*) from jotos.league_members where profile_id = v_uid) >= 10 then return jsonb_build_object('ok', false, 'error', 'too_many'); end if;
  insert into jotos.leagues (name, invite_code, owner_id) values (v_name, jotos.new_invite_code(), v_uid) returning id into v_id;
  insert into jotos.league_members (league_id, profile_id) values (v_id, v_uid);
  return jsonb_build_object('ok', true, 'league', jotos.league_json(v_id, v_uid));
end $$;

create function public.jotos_join_league(p_code text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_code text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g')); l jotos.leagues%rowtype;
begin
  if v_uid is null or not exists (select 1 from jotos.profiles where id = v_uid) then return jsonb_build_object('ok', false, 'error', 'no_citizen'); end if;
  select * into l from jotos.leagues where invite_code = v_code;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if exists (select 1 from jotos.league_members where league_id = l.id and profile_id = v_uid) then
    return jsonb_build_object('ok', true, 'league', jotos.league_json(l.id, v_uid));
  end if;
  if (select count(*) from jotos.league_members where league_id = l.id) >= 50 then return jsonb_build_object('ok', false, 'error', 'full'); end if;
  if (select count(*) from jotos.league_members where profile_id = v_uid) >= 10 then return jsonb_build_object('ok', false, 'error', 'too_many'); end if;
  insert into jotos.league_members (league_id, profile_id) values (l.id, v_uid);
  perform jotos.notify(l.owner_id, 'system', 'New league member', (select display_name from jotos.profiles where id = v_uid) || ' joined ' || l.name || '.', '/app/richlist/friends')
    where l.owner_id is not null and l.owner_id <> v_uid;
  return jsonb_build_object('ok', true, 'league', jotos.league_json(l.id, v_uid));
end $$;

create function public.jotos_leave_league(p_league uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_next uuid;
begin
  delete from jotos.league_members where league_id = p_league and profile_id = v_uid;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_member'); end if;
  if (select owner_id from jotos.leagues where id = p_league) = v_uid then
    select profile_id into v_next from jotos.league_members where league_id = p_league order by joined_at limit 1;
    if v_next is null then delete from jotos.leagues where id = p_league;
    else update jotos.leagues set owner_id = v_next where id = p_league; end if;
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------- updated functions
create or replace function public.jotos_me()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); p jotos.profiles%rowtype; v_acc uuid; a jotos.accounts%rowtype;
begin
  if v_uid is null then return jsonb_build_object('signedIn', false); end if;
  select * into p from jotos.profiles where id = v_uid;
  if not found then return jsonb_build_object('signedIn', true, 'profile', null); end if;
  v_acc := jotos.ensure_account(v_uid);
  select * into a from jotos.accounts where id = v_acc;
  return jsonb_build_object(
    'signedIn', true,
    'profile', jsonb_build_object('id', p.id, 'displayName', p.display_name, 'avatar', p.avatar, 'citizenNo', p.citizen_no,
      'activeTitle', p.active_title, 'titles', to_jsonb(p.titles), 'achievements', p.achievements, 'settings', p.settings,
      'watchlist', to_jsonb(p.watchlist), 'readArticles', to_jsonb(p.read_articles), 'tutorial', p.tutorial,
      'joinedAt', (extract(epoch from p.created_at) * 1000)::bigint),
    'account', jsonb_build_object('id', a.id, 'seasonId', a.season_id, 'cash', a.cash, 'fame', a.fame, 'dividends', a.dividends,
      'trades', a.trades, 'bestNetWorth', a.best_net_worth, 'bestReturn', a.best_return,
      'joinedAt', (extract(epoch from a.joined_at) * 1000)::bigint, 'audit', jotos.audit(a.id)),
    'positions', (select coalesce(jsonb_agg(jsonb_build_object('ticker', ticker, 'qty', qty, 'costBasis', cost_basis)), '[]')
                  from jotos.positions where account_id = a.id),
    'inventory', (select coalesce(jsonb_agg(jsonb_build_object('instanceId', id, 'itemId', item_id, 'purchasedTick', purchased_tick,
                    'purchasedAt', (extract(epoch from purchased_at) * 1000)::bigint, 'pricePaid', price_paid,
                    'fameGranted', fame_granted, 'equipped', equipped) order by purchased_at), '[]')
                  from jotos.inventory where account_id = a.id),
    'executions', (select coalesce(jsonb_agg(x order by x->>'at' desc), '[]') from (
                    select jsonb_build_object('id', id, 'tick', tick, 'at', (extract(epoch from at) * 1000)::bigint, 'ticker', ticker,
                      'side', side, 'qty', qty, 'price', price, 'gross', gross, 'fee', fee, 'net', net, 'realizedPnl', realized_pnl) x
                    from jotos.executions where account_id = a.id order by at desc limit 200) e),
    'ledger', (select coalesce(jsonb_agg(t order by (t->>'seq')::bigint), '[]') from (
                select jsonb_build_object('id', 'tx_' || lt.id, 'seq', lt.id, 'at', (extract(epoch from lt.at) * 1000)::bigint,
                  'tick', lt.tick, 'kind', lt.kind, 'memo', lt.memo, 'ref', lt.ref,
                  'entries', (select jsonb_agg(jsonb_build_object('account', le.account, 'amount', le.amount)) from jotos.ledger_entries le where le.tx_id = lt.id)) t
                from jotos.ledger_tx lt where lt.account_id = a.id order by lt.id desc limit 300) l),
    'equity', (select coalesce(jsonb_agg(jsonb_build_object('t', (extract(epoch from at) * 1000)::bigint, 'v', value) order by at), '[]')
               from (select at, value from jotos.equity where account_id = a.id order by at desc limit 800) q),
    'notifications', (select coalesce(jsonb_agg(jsonb_build_object('id', 'n' || id, 'at', (extract(epoch from at) * 1000)::bigint,
                        'kind', kind, 'title', title, 'body', body, 'link', link, 'read', read) order by id desc), '[]')
                      from (select * from jotos.notifications where profile_id = v_uid order by id desc limit 80) n),
    'archive', (select coalesce(jsonb_agg(data order by season_id desc), '[]') from jotos.archive where profile_id = v_uid),
    'alerts', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'ticker', ticker, 'op', op, 'price', price,
                 'createdAt', (extract(epoch from created_at) * 1000)::bigint) order by created_at), '[]')
               from jotos.price_alerts where profile_id = v_uid)
  );
end $$;

create or replace function public.jotos_update_profile(p_patch jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_name text; p jotos.profiles%rowtype; v_settings jsonb := '{}'; k text;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  select * into p from jotos.profiles where id = v_uid for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'no_citizen'); end if;
  if p_patch ? 'displayName' then
    v_name := jotos.clean_name(p_patch->>'displayName');
    if v_name is null or char_length(v_name) not between 2 and 20 then return jsonb_build_object('ok', false, 'error', 'invalid_name'); end if;
    if exists (select 1 from jotos.profiles where lower(display_name) = lower(v_name) and id <> v_uid) then
      return jsonb_build_object('ok', false, 'error', 'name_taken');
    end if;
    update jotos.profiles set display_name = v_name where id = v_uid;
  end if;
  if p_patch ? 'avatar' then
    update jotos.profiles set avatar = jsonb_build_object('glyph', left(coalesce(p_patch->'avatar'->>'glyph', 'crown'), 16),
                                                          'color', left(coalesce(p_patch->'avatar'->>'color', '#d4af37'), 16))
     where id = v_uid;
  end if;
  if p_patch ? 'activeTitle' and (p_patch->>'activeTitle') = any (p.titles) then
    update jotos.profiles set active_title = p_patch->>'activeTitle' where id = v_uid;
  end if;
  if jsonb_typeof(p_patch->'settings') = 'object' then
    for k in select jsonb_object_keys(p_patch->'settings') loop
      if k in ('wallpaper', 'textScale', 'reducedMotion', 'notifyFills', 'notifyNews', 'notifyDividends', 'banners', 'quietHours', 'notifySeason') then
        v_settings := v_settings || jsonb_build_object(k, p_patch->'settings'->k);
      end if;
    end loop;
    update jotos.profiles set settings = settings || v_settings where id = v_uid;
  end if;
  if jsonb_typeof(p_patch->'watchlist') = 'array' then
    update jotos.profiles set watchlist = (
      select coalesce(array_agg(distinct t), '{}') from jsonb_array_elements_text(p_patch->'watchlist') t
      where t in (select ticker from jotos.quotes))
     where id = v_uid;
  end if;
  if jsonb_typeof(p_patch->'tutorial') = 'object' then
    update jotos.profiles set tutorial = tutorial || jsonb_build_object('rich_list', true)
     where id = v_uid and (p_patch->'tutorial'->>'rich_list') = 'true';
  end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.jotos_place_order(p_ticker text, p_side text, p_qty bigint, p_key text, p_expected_tick bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid(); v_acc jotos.accounts%rowtype; v_world record; v_cfg jsonb; v_q jotos.quotes%rowtype;
  v_replay jsonb; v_frac numeric; v_slip numeric; v_price bigint; v_gross bigint; v_fee bigint; v_net bigint;
  v_pos jotos.positions%rowtype; v_basis bigint; v_realized bigint; v_ex uuid := gen_random_uuid(); v_result jsonb;
  v_settings jsonb;
begin
  if v_uid is null or not exists (select 1 from jotos.profiles where id = v_uid) then
    return jsonb_build_object('ok', false, 'error', 'no_citizen');
  end if;
  if p_key is null or length(p_key) > 100 then return jsonb_build_object('ok', false, 'error', 'invalid_quantity'); end if;
  select * into v_acc from jotos.accounts where id = jotos.ensure_account(v_uid) for update;
  select result into v_replay from jotos.requests where account_id = v_acc.id and idem_key = p_key;
  if found then return v_replay; end if;
  -- rate limit: at most 30 fills per account per minute
  if (select count(*) from jotos.executions where account_id = v_acc.id and at > now() - interval '1 minute') >= 30 then
    return jsonb_build_object('ok', false, 'error', 'rate_limited');
  end if;

  select tick, config into v_world from jotos.world where id = 1 for share;
  v_cfg := v_world.config;
  select * into v_q from jotos.quotes where ticker = p_ticker;
  if not found then return jsonb_build_object('ok', false, 'error', 'unknown_ticker'); end if;
  if p_expected_tick is distinct from v_world.tick then return jsonb_build_object('ok', false, 'error', 'stale_quote'); end if;
  if p_side not in ('buy', 'sell') or p_qty is null or p_qty < 1 or p_qty > (v_cfg->>'maxSharesPerOrder')::bigint then
    return jsonb_build_object('ok', false, 'error', 'invalid_quantity');
  end if;
  if v_q.halted then return jsonb_build_object('ok', false, 'error', 'halted'); end if;

  v_frac := (v_q.mid * p_qty)::numeric / v_q.depth;
  if v_frac > (v_cfg->>'maxOrderDepthFraction')::numeric then return jsonb_build_object('ok', false, 'error', 'too_large'); end if;
  v_slip := round((v_cfg->>'slippageBpsPerDepth')::numeric * v_frac * 100) / 100;
  if p_side = 'buy' then
    v_price := ceil(v_q.ask * (1 + v_slip / 10000));
  else
    v_price := greatest(1, floor(v_q.bid * (1 - v_slip / 10000)));
  end if;
  v_gross := v_price * p_qty;
  v_fee := greatest((v_cfg->>'minFee')::bigint, jotos.bps(v_gross, (v_cfg->>'feeBps')::int));

  if p_side = 'buy' then
    v_net := -(v_gross + v_fee);
    if v_acc.cash + v_net < 0 then return jsonb_build_object('ok', false, 'error', 'insufficient_funds'); end if;
    perform jotos.post(v_acc.season_id, v_acc.id, 'trade_buy', format('Bought %s %s @ %s', p_qty, p_ticker, v_price), v_ex::text, v_world.tick,
      jsonb_build_array(jsonb_build_object('account', 'cash:' || v_acc.id, 'amount', v_net),
                        jsonb_build_object('account', 'sys:market', 'amount', v_gross),
                        jsonb_build_object('account', 'sys:fees', 'amount', v_fee)));
    insert into jotos.positions (account_id, ticker, qty, cost_basis) values (v_acc.id, p_ticker, p_qty, v_gross + v_fee)
      on conflict (account_id, ticker) do update set qty = jotos.positions.qty + excluded.qty,
                                                     cost_basis = jotos.positions.cost_basis + excluded.cost_basis;
  else
    select * into v_pos from jotos.positions where account_id = v_acc.id and ticker = p_ticker for update;
    if not found or v_pos.qty < p_qty then return jsonb_build_object('ok', false, 'error', 'insufficient_shares'); end if;
    v_net := v_gross - v_fee;
    if v_net <= 0 then return jsonb_build_object('ok', false, 'error', 'proceeds_below_fee'); end if;
    perform jotos.post(v_acc.season_id, v_acc.id, 'trade_sell', format('Sold %s %s @ %s', p_qty, p_ticker, v_price), v_ex::text, v_world.tick,
      jsonb_build_array(jsonb_build_object('account', 'sys:market', 'amount', -v_gross),
                        jsonb_build_object('account', 'cash:' || v_acc.id, 'amount', v_net),
                        jsonb_build_object('account', 'sys:fees', 'amount', v_fee)));
    v_basis := round(v_pos.cost_basis::numeric * p_qty / v_pos.qty);
    v_realized := v_net - v_basis;
    if v_pos.qty = p_qty then
      delete from jotos.positions where account_id = v_acc.id and ticker = p_ticker;
    else
      update jotos.positions set qty = qty - p_qty, cost_basis = cost_basis - v_basis where account_id = v_acc.id and ticker = p_ticker;
    end if;
  end if;

  insert into jotos.executions (id, account_id, tick, ticker, side, qty, price, gross, fee, net, realized_pnl)
    values (v_ex, v_acc.id, v_world.tick, p_ticker, p_side, p_qty, v_price, v_gross, v_fee, v_net, v_realized);
  update jotos.accounts set trades = trades + 1 where id = v_acc.id;
  update jotos.profiles set tutorial = tutorial || '{"trade": true}' where id = v_uid returning settings into v_settings;
  perform jotos.unlock(v_uid, 'first_trade');
  if coalesce((v_settings->>'notifyFills')::boolean, true) then
    perform jotos.notify(v_uid, 'fill', format('Order filled: %s %s', case when p_side = 'buy' then 'Bought' else 'Sold' end, p_ticker),
      format('%s × P%s · fee P%s', p_qty, to_char(v_price / 100.0, 'FM999,999,990.00'), to_char(v_fee / 100.0, 'FM999,999,990.00')),
      '/app/robinu/stock/' || p_ticker);
  end if;
  perform jotos.sample_equity(v_acc.id);

  v_result := jsonb_build_object('ok', true, 'execution', jsonb_build_object(
    'id', v_ex, 'tick', v_world.tick, 'at', (extract(epoch from now()) * 1000)::bigint, 'ticker', p_ticker, 'side', p_side,
    'qty', p_qty, 'price', v_price, 'gross', v_gross, 'fee', v_fee, 'net', v_net, 'realizedPnl', v_realized));
  insert into jotos.requests (account_id, idem_key, kind, result) values (v_acc.id, p_key, 'order', v_result);
  return v_result;
end $$;

create or replace function public.jotos_buy_item(p_item text, p_key text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_acc jotos.accounts%rowtype; c jotos.catalog%rowtype; v_replay jsonb; v_owned int;
        v_fame int; v_tick bigint; v_factor numeric; v_id uuid := gen_random_uuid(); v_equip boolean; v_result jsonb;
begin
  if v_uid is null or not exists (select 1 from jotos.profiles where id = v_uid) then return jsonb_build_object('ok', false, 'error', 'no_citizen'); end if;
  select * into v_acc from jotos.accounts where id = jotos.ensure_account(v_uid) for update;
  select result into v_replay from jotos.requests where account_id = v_acc.id and idem_key = p_key;
  if found then return v_replay; end if;
  if (select count(*) from jotos.requests where account_id = v_acc.id and kind in ('buy', 'sell') and at > now() - interval '1 minute') >= 20 then
    return jsonb_build_object('ok', false, 'error', 'rate_limited');
  end if;
  select * into c from jotos.catalog where id = p_item;
  if not found then return jsonb_build_object('ok', false, 'error', 'unknown_item'); end if;
  select count(*) into v_owned from jotos.inventory where account_id = v_acc.id and item_id = p_item;
  if v_owned >= c.max_per_player then return jsonb_build_object('ok', false, 'error', 'limit_reached'); end if;
  if v_acc.cash < c.price then return jsonb_build_object('ok', false, 'error', 'insufficient_funds'); end if;
  select tick, (config->>'duplicateFameFactor')::numeric into v_tick, v_factor from jotos.world where id = 1;
  v_fame := floor(c.fame * power(v_factor, v_owned));
  perform jotos.post(v_acc.season_id, v_acc.id, 'purchase', 'Jotazon: ' || p_item, v_id::text, v_tick,
    jsonb_build_array(jsonb_build_object('account', 'cash:' || v_acc.id, 'amount', -c.price),
                      jsonb_build_object('account', 'sys:jotazon', 'amount', c.price)));
  v_equip := c.slot is not null and not exists (
    select 1 from jotos.inventory i join jotos.catalog k on k.id = i.item_id where i.account_id = v_acc.id and i.equipped and k.slot = c.slot);
  insert into jotos.inventory (id, account_id, item_id, price_paid, fame_granted, equipped, purchased_tick)
    values (v_id, v_acc.id, p_item, c.price, v_fame, v_equip, v_tick);
  update jotos.accounts set fame = fame + v_fame where id = v_acc.id returning * into v_acc;
  perform jotos.unlock(v_uid, 'first_bling');
  if p_item = 'itm_chain' then
    update jotos.profiles set tutorial = tutorial || '{"buy_chain": true}' where id = v_uid;
    perform jotos.unlock(v_uid, 'gold_chain');
  end if;
  if v_acc.fame >= 100 then perform jotos.unlock(v_uid, 'somebody'); end if;
  perform jotos.sample_equity(v_acc.id);
  v_result := jsonb_build_object('ok', true, 'value', jsonb_build_object('instanceId', v_id, 'itemId', p_item, 'purchasedTick', v_tick,
    'purchasedAt', (extract(epoch from now()) * 1000)::bigint, 'pricePaid', c.price, 'fameGranted', v_fame, 'equipped', v_equip));
  insert into jotos.requests (account_id, idem_key, kind, result) values (v_acc.id, p_key, 'buy', v_result);
  return v_result;
end $$;

create or replace function public.jotos_sell_item(p_instance uuid, p_key text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_acc jotos.accounts%rowtype; i jotos.inventory%rowtype; c jotos.catalog%rowtype;
        v_replay jsonb; v_value bigint; v_tick bigint; v_result jsonb;
begin
  if v_uid is null or not exists (select 1 from jotos.profiles where id = v_uid) then return jsonb_build_object('ok', false, 'error', 'no_citizen'); end if;
  select * into v_acc from jotos.accounts where id = jotos.ensure_account(v_uid) for update;
  select result into v_replay from jotos.requests where account_id = v_acc.id and idem_key = p_key;
  if found then return v_replay; end if;
  if (select count(*) from jotos.requests where account_id = v_acc.id and kind in ('buy', 'sell') and at > now() - interval '1 minute') >= 20 then
    return jsonb_build_object('ok', false, 'error', 'rate_limited');
  end if;
  select * into i from jotos.inventory where id = p_instance and account_id = v_acc.id for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_owned'); end if;
  select * into c from jotos.catalog where id = i.item_id;
  v_value := jotos.bps(i.price_paid, c.resale_bps);
  select tick into v_tick from jotos.world where id = 1;
  if v_value > 0 then
    perform jotos.post(v_acc.season_id, v_acc.id, 'resale', 'Resold ' || i.item_id, i.id::text, v_tick,
      jsonb_build_array(jsonb_build_object('account', 'sys:jotazon', 'amount', -v_value),
                        jsonb_build_object('account', 'cash:' || v_acc.id, 'amount', v_value)));
  end if;
  delete from jotos.inventory where id = i.id;
  update jotos.accounts set fame = fame - i.fame_granted where id = v_acc.id;
  perform jotos.sample_equity(v_acc.id);
  v_result := jsonb_build_object('ok', true, 'value', v_value);
  insert into jotos.requests (account_id, idem_key, kind, result) values (v_acc.id, p_key, 'sell', v_result);
  return v_result;
end $$;

create or replace function public.jotos_worker_apply(p_secret text, p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare w jotos.world%rowtype; d record; v_total bigint; acc record; v_rollover jsonb; a jsonb; v_season text;
begin
  perform jotos.check_secret(p_secret);
  select * into w from jotos.world where id = 1 for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'not_initialized'); end if;
  if w.tick <> (p->>'fromTick')::bigint then
    return jsonb_build_object('ok', false, 'reason', 'conflict', 'tick', w.tick);
  end if;

  if (p->>'toTick')::bigint > w.tick then
    insert into jotos.jobs (job_key, detail) values ('tick:' || (p->>'toTick'), jsonb_build_object('from', w.tick))
      on conflict do nothing;
    if not found then return jsonb_build_object('ok', false, 'reason', 'duplicate'); end if;
    update jotos.world set tick = (p->>'toTick')::bigint, last_tick_at = to_timestamp((p->>'lastTickAt')::double precision / 1000),
           market = p->'market', earnings = p->'earnings', updated_at = now()
     where id = 1;
    perform jotos.write_market(p);
    v_season := w.season_id;

    -- dividends: one ledger transaction per holder per payment
    for d in select (x->>'tick')::bigint as tick, x->>'ticker' as ticker, (x->>'perShare')::bigint as per_share
             from jsonb_array_elements(p->'dividends') x loop
      for acc in select pos.account_id, pos.qty, ac.profile_id from jotos.positions pos
                 join jotos.accounts ac on ac.id = pos.account_id where pos.ticker = d.ticker and ac.season_id = v_season loop
        v_total := acc.qty * d.per_share;
        perform jotos.post(v_season, acc.account_id, 'dividend', format('Dividend %s: %s × P%s', d.ticker, acc.qty, to_char(d.per_share / 100.0, 'FM999,990.00')),
          null, d.tick, jsonb_build_array(jsonb_build_object('account', 'sys:issuers', 'amount', -v_total),
                                          jsonb_build_object('account', 'cash:' || acc.account_id, 'amount', v_total)));
        update jotos.accounts set dividends = dividends + v_total where id = acc.account_id;
        perform jotos.unlock(acc.profile_id, 'dividend');
      end loop;
    end loop;
    if jsonb_array_length(coalesce(p->'dividends', '[]')) > 0 then
      insert into jotos.notifications (profile_id, kind, title, body, link)
        select ac.profile_id, 'dividend', 'Dividends received', format('P%s from %s', to_char(sum(e.amount) / 100.0, 'FM999,999,990.00'), string_agg(distinct split_part(t.memo, ':', 1), ', ')), '/app/bank'
        from jotos.ledger_tx t join jotos.ledger_entries e on e.tx_id = t.id and e.account = 'cash:' || t.account_id
        join jotos.accounts ac on ac.id = t.account_id join jotos.profiles pr on pr.id = ac.profile_id
        where t.kind = 'dividend' and t.tick > w.tick and t.season_id = v_season
          and coalesce((pr.settings->>'notifyDividends')::boolean, true)
        group by ac.profile_id;
    end if;

    -- major news → notify citizens who hold or watch the tickers
    for a in select x from jsonb_array_elements(p->'news') x where (x->>'major')::boolean loop
      insert into jotos.notifications (profile_id, kind, title, body, link)
        select distinct pr.id, 'news', case when a->>'label' = 'rumor' then 'Rumor on Penn Street' else 'Jottonia Times' end,
               a->>'headline', '/app/times/article/' || (a->>'id')
        from jotos.profiles pr
        where coalesce((pr.settings->>'notifyNews')::boolean, true)
          and (pr.watchlist && array(select jsonb_array_elements_text(a->'tickers'))
               or exists (select 1 from jotos.positions pos join jotos.accounts ac on ac.id = pos.account_id
                          where ac.profile_id = pr.id and ac.season_id = v_season
                            and pos.ticker in (select jsonb_array_elements_text(a->'tickers'))));
    end loop;

    if (p->>'sampleEquity')::boolean then
      for acc in select id from jotos.accounts where season_id = v_season loop
        perform jotos.sample_equity(acc.id);
      end loop;
    end if;

    perform jotos.after_tick(v_season);

    -- housekeeping
    delete from jotos.market_ticks where tick < (p->>'toTick')::bigint - 300;
    delete from jotos.candles where tick < (p->>'toTick')::bigint - (w.config->>'ticksPerDay')::int * 8;
    delete from jotos.news where tick < (p->>'toTick')::bigint - (w.config->>'ticksPerDay')::int * 14;
    delete from jotos.equity where at < now() - interval '9 days';
    delete from jotos.jobs where job_key like 'tick:%' and done_at < now() - interval '2 days';
  end if;

  if p ? 'rollover' then
    v_rollover := jotos.rollover(p->'rollover');
  end if;
  return jsonb_build_object('ok', true, 'tick', (p->>'toTick')::bigint, 'rollover', v_rollover);
end $$;

-- ---------------------------------------------------------------- grants
revoke all on function public.jotos_add_alert(text, text, bigint), public.jotos_remove_alert(uuid), public.jotos_my_leagues(),
  public.jotos_create_league(text), public.jotos_join_league(text), public.jotos_leave_league(uuid) from public, anon;
grant execute on function public.jotos_add_alert(text, text, bigint), public.jotos_remove_alert(uuid), public.jotos_my_leagues(),
  public.jotos_create_league(text), public.jotos_join_league(text), public.jotos_leave_league(uuid) to authenticated;
revoke execute on all functions in schema jotos from public, anon, authenticated;
