-- JotOS Phase 2 — public RPCs. All SECURITY DEFINER with an empty search_path;
-- every citizen action is validated server-side and runs as one transaction.

-- ---------------------------------------------------------------- market snapshot (public)
-- Realised market data only. Hidden simulation internals (fundamental, transient,
-- queued impact, pending rumours) are stripped. p_since_tick = -1 returns full history.
create function public.jotos_snapshot(p_since_tick bigint default -1)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare w jotos.world%rowtype; v_from bigint; v_candle_from bigint; v_season jotos.seasons%rowtype;
begin
  select * into w from jotos.world where id = 1;
  if not found then return jsonb_build_object('ready', false); end if;
  select * into v_season from jotos.seasons where id = w.season_id;
  v_from := case when p_since_tick < 0 then w.tick - 240 else greatest(p_since_tick, w.tick - 240) end;
  v_candle_from := case when p_since_tick < 0 then -1 else p_since_tick - (w.config->>'candleTicks')::int end;
  return jsonb_build_object(
    'ready', true,
    'serverNow', (extract(epoch from now()) * 1000)::bigint,
    'tick', w.tick,
    'lastTickAt', (extract(epoch from w.last_tick_at) * 1000)::bigint,
    'regime', w.market->'regime',
    'config', w.config,
    'earnings', w.earnings,
    'season', jsonb_build_object('id', v_season.id, 'startMs', (extract(epoch from v_season.starts_at) * 1000)::bigint,
                                 'endMs', (extract(epoch from v_season.ends_at) * 1000)::bigint),
    'companies', (select jsonb_object_agg(k, (v - 'fundamental' - 'transient' - 'pendingImpact' - 'raw' - 'rawT' - 'candles'))
                  from jsonb_each(w.market->'companies') e(k, v)),
    'ticks', (select coalesce(jsonb_object_agg(ticker, jsonb_build_object('t', ts, 'at', ats, 'p', ps)), '{}')
              from (select ticker, array_agg(tick order by tick) ts,
                           array_agg((extract(epoch from at) * 1000)::bigint order by tick) ats,
                           array_agg(price order by tick) ps
                    from jotos.market_ticks where tick > v_from group by ticker) x),
    'candles', (select coalesce(jsonb_object_agg(ticker, cs), '{}')
                from (select ticker, jsonb_agg(jsonb_build_array(tick, (extract(epoch from at) * 1000)::bigint, o, h, l, c) order by tick) cs
                      from jotos.candles where tick > v_candle_from
                        and tick > w.tick - (w.config->>'ticksPerDay')::int * 7 - 15
                      group by ticker) y),
    'news', (select coalesce(jsonb_agg(article order by tick desc, id desc), '[]')
             from (select article, tick, id from jotos.news
                   where tick > case when p_since_tick < 0 then -1 else p_since_tick end
                   order by tick desc, id desc limit 150) n)
  );
end $$;

-- ---------------------------------------------------------------- citizen state
create function public.jotos_me()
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
    'archive', (select coalesce(jsonb_agg(data order by season_id desc), '[]') from jotos.archive where profile_id = v_uid)
  );
end $$;

create function jotos.clean_name(p text) returns text language sql immutable set search_path = '' as $$
  select nullif(btrim(regexp_replace(regexp_replace(normalize(coalesce(p, ''), NFKC), '[\x00-\x1f\x7f<>]', '', 'g'), '\s+', ' ', 'g')), '')
$$;

create function public.jotos_register(p_display_name text, p_avatar jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_name text := jotos.clean_name(p_display_name);
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if v_name is null or char_length(v_name) not between 2 and 20 then
    return jsonb_build_object('ok', false, 'error', 'invalid_name');
  end if;
  if exists (select 1 from jotos.profiles where id = v_uid) then return jsonb_build_object('ok', false, 'error', 'already_registered'); end if;
  if exists (select 1 from jotos.profiles where lower(display_name) = lower(v_name)) then
    return jsonb_build_object('ok', false, 'error', 'name_taken');
  end if;
  insert into jotos.profiles (id, display_name, avatar, citizen_no, active_title)
    values (v_uid, v_name,
            jsonb_build_object('glyph', left(coalesce(p_avatar->>'glyph', 'crown'), 16), 'color', left(coalesce(p_avatar->>'color', '#d4af37'), 16)),
            'JT-' || nextval('jotos.citizen_seq'), 'Citizen');
  perform jotos.ensure_account(v_uid);
  perform jotos.unlock(v_uid, 'citizen');
  return jsonb_build_object('ok', true);
end $$;

-- Whitelisted profile edits: displayName, avatar, activeTitle, settings, watchlist, tutorial flags.
create function public.jotos_update_profile(p_patch jsonb)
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
      if k in ('wallpaper', 'textScale', 'reducedMotion', 'notifyFills', 'notifyNews', 'notifyDividends', 'banners', 'quietHours') then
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

create function public.jotos_mark_read(p_article text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_count int;
begin
  if v_uid is null or not exists (select 1 from jotos.news where id = p_article) then return; end if;
  update jotos.profiles
     set read_articles = (array[p_article] || array_remove(read_articles, p_article))[1:300],
         tutorial = tutorial || '{"read_news": true}'
   where id = v_uid and not (p_article = any (read_articles))
   returning cardinality(read_articles) into v_count;
  if v_count >= 5 then perform jotos.unlock(v_uid, 'reader'); end if;
end $$;

create function public.jotos_mark_notifications_read()
returns void language sql security definer set search_path = '' as $$
  update jotos.notifications set read = true where profile_id = auth.uid() and not read;
$$;

-- ---------------------------------------------------------------- trading
create function public.jotos_place_order(p_ticker text, p_side text, p_qty bigint, p_key text, p_expected_tick bigint)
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

-- ---------------------------------------------------------------- Jotazon
create function public.jotos_buy_item(p_item text, p_key text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_acc jotos.accounts%rowtype; c jotos.catalog%rowtype; v_replay jsonb; v_owned int;
        v_fame int; v_tick bigint; v_factor numeric; v_id uuid := gen_random_uuid(); v_equip boolean; v_result jsonb;
begin
  if v_uid is null or not exists (select 1 from jotos.profiles where id = v_uid) then return jsonb_build_object('ok', false, 'error', 'no_citizen'); end if;
  select * into v_acc from jotos.accounts where id = jotos.ensure_account(v_uid) for update;
  select result into v_replay from jotos.requests where account_id = v_acc.id and idem_key = p_key;
  if found then return v_replay; end if;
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

create function public.jotos_sell_item(p_instance uuid, p_key text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_acc jotos.accounts%rowtype; i jotos.inventory%rowtype; c jotos.catalog%rowtype;
        v_replay jsonb; v_value bigint; v_tick bigint; v_result jsonb;
begin
  if v_uid is null or not exists (select 1 from jotos.profiles where id = v_uid) then return jsonb_build_object('ok', false, 'error', 'no_citizen'); end if;
  select * into v_acc from jotos.accounts where id = jotos.ensure_account(v_uid) for update;
  select result into v_replay from jotos.requests where account_id = v_acc.id and idem_key = p_key;
  if found then return v_replay; end if;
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

create function public.jotos_toggle_equip(p_instance uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_acc uuid; i jotos.inventory%rowtype; v_slot text;
begin
  if v_uid is null then return false; end if;
  v_acc := jotos.ensure_account(v_uid);
  select * into i from jotos.inventory where id = p_instance and account_id = v_acc for update;
  if not found then return false; end if;
  select slot into v_slot from jotos.catalog where id = i.item_id;
  if v_slot is null then return false; end if;
  if i.equipped then
    update jotos.inventory set equipped = false where id = i.id;
  else
    update jotos.inventory set equipped = false
     where account_id = v_acc and item_id in (select id from jotos.catalog where slot = v_slot);
    update jotos.inventory set equipped = true where id = i.id;
  end if;
  return true;
end $$;

-- ---------------------------------------------------------------- Rich List
create function public.jotos_leaderboard()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(r order by (r->>'netWorth')::bigint desc), '[]') from (
    select jsonb_build_object('id', a.profile_id, 'name', p.display_name, 'avatar', p.avatar, 'title', p.active_title,
             'isPlayer', a.profile_id = auth.uid(), 'isDemo', false,
             'netWorth', jotos.net_worth(a.id),
             'returnPct', jotos.net_worth(a.id)::double precision / (w.config->>'startingCash')::bigint - 1,
             'fame', a.fame) r
    from jotos.world w join jotos.accounts a on a.season_id = w.season_id join jotos.profiles p on p.id = a.profile_id
    where w.id = 1
    order by jotos.net_worth(a.id) desc limit 200) x
$$;

-- ---------------------------------------------------------------- grants
revoke all on function public.jotos_snapshot(bigint), public.jotos_me(), public.jotos_register(text, jsonb),
  public.jotos_update_profile(jsonb), public.jotos_mark_read(text), public.jotos_mark_notifications_read(),
  public.jotos_place_order(text, text, bigint, text, bigint), public.jotos_buy_item(text, text),
  public.jotos_sell_item(uuid, text), public.jotos_toggle_equip(uuid), public.jotos_leaderboard() from public;
grant execute on function public.jotos_snapshot(bigint), public.jotos_leaderboard() to anon, authenticated;
grant execute on function public.jotos_me(), public.jotos_register(text, jsonb), public.jotos_update_profile(jsonb),
  public.jotos_mark_read(text), public.jotos_mark_notifications_read(), public.jotos_place_order(text, text, bigint, text, bigint),
  public.jotos_buy_item(text, text), public.jotos_sell_item(uuid, text), public.jotos_toggle_equip(uuid) to authenticated;
