-- Currency renamed for players: Penn (P) -> Spenn (Ꞩ). Re-create functions whose messages format amounts.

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
      format('%s × Ꞩ%s · fee Ꞩ%s', p_qty, to_char(v_price / 100.0, 'FM999,999,990.00'), to_char(v_fee / 100.0, 'FM999,999,990.00')),
      '/app/robinu/stock/' || p_ticker);
  end if;
  perform jotos.sample_equity(v_acc.id);

  v_result := jsonb_build_object('ok', true, 'execution', jsonb_build_object(
    'id', v_ex, 'tick', v_world.tick, 'at', (extract(epoch from now()) * 1000)::bigint, 'ticker', p_ticker, 'side', p_side,
    'qty', p_qty, 'price', v_price, 'gross', v_gross, 'fee', v_fee, 'net', v_net, 'realizedPnl', v_realized));
  insert into jotos.requests (account_id, idem_key, kind, result) values (v_acc.id, p_key, 'order', v_result);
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
        perform jotos.post(v_season, acc.account_id, 'dividend', format('Dividend %s: %s × Ꞩ%s', d.ticker, acc.qty, to_char(d.per_share / 100.0, 'FM999,990.00')),
          null, d.tick, jsonb_build_array(jsonb_build_object('account', 'sys:issuers', 'amount', -v_total),
                                          jsonb_build_object('account', 'cash:' || acc.account_id, 'amount', v_total)));
        update jotos.accounts set dividends = dividends + v_total where id = acc.account_id;
        perform jotos.unlock(acc.profile_id, 'dividend');
      end loop;
    end loop;
    if jsonb_array_length(coalesce(p->'dividends', '[]')) > 0 then
      insert into jotos.notifications (profile_id, kind, title, body, link)
        select ac.profile_id, 'dividend', 'Dividends received', format('Ꞩ%s from %s', to_char(sum(e.amount) / 100.0, 'FM999,999,990.00'), string_agg(distinct split_part(t.memo, ':', 1), ', ')), '/app/bank'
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

create or replace function jotos.after_tick(p_season text) returns void language plpgsql set search_path = '' as $$
begin
  -- one-shot price alerts
  with hit as (
    delete from jotos.price_alerts a using jotos.quotes q
    where q.ticker = a.ticker and ((a.op = 'above' and q.mid >= a.price) or (a.op = 'below' and q.mid <= a.price))
    returning a.profile_id, a.ticker, a.op, a.price, q.mid)
  insert into jotos.notifications (profile_id, kind, title, body, link)
  select profile_id, 'alert',
         format('Price alert: %s %s Ꞩ%s', ticker, case op when 'above' then '≥' else '≤' end, to_char(price / 100.0, 'FM999,999,990.00')),
         format('%s is now Ꞩ%s.', ticker, to_char(mid / 100.0, 'FM999,999,990.00')),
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

create or replace function jotos.rollover(p_next jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare w jotos.world%rowtype; v_old jotos.seasons%rowtype; r record; v_field int; v_trophies text[]; v_start bigint;
begin
  select * into w from jotos.world where id = 1;
  select * into v_old from jotos.seasons where id = w.season_id;
  if now() < v_old.ends_at then
    return jsonb_build_object('ok', false, 'reason', 'not_due', 'endsAt', v_old.ends_at);
  end if;
  if to_timestamp((p_next->>'startMs')::double precision / 1000) <> v_old.ends_at then
    return jsonb_build_object('ok', false, 'reason', 'bad_next_season');
  end if;
  begin
    insert into jotos.jobs (job_key) values ('rollover:' || v_old.id);
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'reason', 'already_rolled');
  end;
  v_start := (w.config->>'startingCash')::bigint;
  select count(*) into v_field from jotos.accounts where season_id = v_old.id;

  for r in
    select a.*, p.display_name, jotos.net_worth(a.id) as nw,
           rank() over (order by jotos.net_worth(a.id) desc) as rk,
           rank() over (order by a.fame desc) as rk_fame,
           (a.trades > 0 or exists (select 1 from jotos.inventory i where i.account_id = a.id)
                         or exists (select 1 from jotos.positions x where x.account_id = a.id)) as active
    from jotos.accounts a join jotos.profiles p on p.id = a.profile_id where a.season_id = v_old.id
  loop
    if r.active then
      v_trophies := '{}';
      if r.rk = 1 then v_trophies := v_trophies || 'Weekly Champion'::text; end if;
      if r.rk between 2 and 3 then v_trophies := v_trophies || 'Podium Finish'::text; end if;
      if r.rk_fame = 1 and r.fame > 0 then v_trophies := v_trophies || 'Most Famous'::text; end if;
      if r.nw::numeric / v_start - 1 >= 0.1 then v_trophies := v_trophies || 'Double-Digit Return'::text; end if;
      insert into jotos.archive (season_id, profile_id, data) values (v_old.id, r.profile_id, jsonb_build_object(
        'seasonId', v_old.id, 'startMs', (extract(epoch from v_old.starts_at) * 1000)::bigint, 'endMs', (extract(epoch from v_old.ends_at) * 1000)::bigint,
        'finalNetWorth', r.nw, 'returnPct', r.nw::double precision / v_start - 1, 'fame', r.fame,
        'rankNetWorth', r.rk, 'rankFame', r.rk_fame, 'fieldSize', v_field, 'trophies', to_jsonb(v_trophies),
        'possessions', (select coalesce(jsonb_agg(jsonb_build_object('itemId', i.item_id, 'name', i.item_id, 'pricePaid', i.price_paid)), '[]')
                        from jotos.inventory i where i.account_id = r.id),
        'topHoldings', (select coalesce(jsonb_agg(h), '[]') from (
                          select jsonb_build_object('ticker', x.ticker, 'qty', x.qty, 'value', x.qty * q.mid) h
                          from jotos.positions x join jotos.quotes q on q.ticker = x.ticker where x.account_id = r.id
                          order by x.qty * q.mid desc limit 5) hh),
        'trades', r.trades)) on conflict do nothing;
      perform jotos.unlock(r.profile_id, 'season_done');
      if r.rk = 1 then perform jotos.unlock(r.profile_id, 'champion'); end if;
      perform jotos.notify(r.profile_id, 'season', 'Season ' || v_old.id || ' has closed',
        format('You finished #%s of %s with Ꞩ%s. A new week begins — everyone starts equal.', r.rk, v_field, to_char(r.nw / 100.0, 'FM999,999,999,990.00')),
        '/app/richlist/archive');
    end if;
    if r.cash > 0 then
      perform jotos.post(v_old.id, r.id, 'season_close', 'Season ' || v_old.id || ' closed', null, w.tick,
        jsonb_build_array(jsonb_build_object('account', 'cash:' || r.id, 'amount', -r.cash),
                          jsonb_build_object('account', 'sys:season_close', 'amount', r.cash)));
    end if;
  end loop;

  update jotos.seasons set status = 'closed', closed_at = now() where id = v_old.id;
  insert into jotos.seasons (id, starts_at, ends_at)
    values (p_next->>'id', to_timestamp((p_next->>'startMs')::double precision / 1000), to_timestamp((p_next->>'endMs')::double precision / 1000))
    on conflict (id) do nothing;
  update jotos.world set season_id = p_next->>'id' where id = 1;
  return jsonb_build_object('ok', true, 'closed', v_old.id, 'opened', p_next->>'id', 'field', v_field);
end $$;

-- Existing citizen-facing text: P<digits> -> Ꞩ<digits>
update jotos.notifications set title = regexp_replace(title, 'P(?=[0-9])', 'Ꞩ', 'g'), body = regexp_replace(body, 'P(?=[0-9])', 'Ꞩ', 'g')
 where title ~ 'P[0-9]' or body ~ 'P[0-9]';
update jotos.ledger_tx set memo = regexp_replace(memo, '× P(?=[0-9])', '× Ꞩ', 'g') where memo ~ '× P[0-9]';
revoke execute on all functions in schema jotos from public, anon, authenticated;
