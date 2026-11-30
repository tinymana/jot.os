-- JotOS Phase 2 — market worker interface. Called only by the jotos-tick Edge Function,
-- which is triggered by pg_cron every minute. Every call must present the tick secret
-- (stored in jotos.secrets, never exposed to clients). Writes are atomic and guarded by
-- optimistic concurrency (expected tick) plus unique job keys, so retries cannot double-apply.

create function jotos.check_secret(p_secret text) returns void language plpgsql stable set search_path = '' as $$
begin
  if p_secret is null or p_secret <> (select tick_secret from jotos.secrets where id = 1) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
end $$;

create function public.jotos_worker_load(p_secret text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare w jotos.world%rowtype; s jotos.seasons%rowtype;
begin
  perform jotos.check_secret(p_secret);
  select * into w from jotos.world where id = 1;
  if not found then return jsonb_build_object('initialized', false, 'nowMs', (extract(epoch from now()) * 1000)::bigint); end if;
  select * into s from jotos.seasons where id = w.season_id;
  return jsonb_build_object(
    'initialized', true,
    'nowMs', (extract(epoch from now()) * 1000)::bigint,
    'seed', (select seed from jotos.secrets where id = 1),
    'tick', w.tick, 'market', w.market, 'config', w.config,
    'season', jsonb_build_object('id', s.id, 'startMs', (extract(epoch from s.starts_at) * 1000)::bigint, 'endMs', (extract(epoch from s.ends_at) * 1000)::bigint),
    -- aggregate signed order flow (mid notional) executed during the current tick, per ticker
    'pressure', (select coalesce(jsonb_object_agg(e.ticker, e.flow), '{}') from (
                   select x.ticker, sum(case when x.side = 'buy' then 1 else -1 end * x.qty * q.mid) as flow
                   from jotos.executions x join jotos.quotes q on q.ticker = x.ticker
                   where x.tick = w.tick group by x.ticker) e)
  );
end $$;

-- Shared by init/apply: upsert market data from a worker payload.
create function jotos.write_market(p jsonb) returns void language plpgsql set search_path = '' as $$
begin
  insert into jotos.quotes (ticker, tick, mid, bid, ask, spread_bps, halted, depth, day_open, day_high, day_low)
    select q->>'ticker', (q->>'tick')::bigint, (q->>'mid')::bigint, (q->>'bid')::bigint, (q->>'ask')::bigint, (q->>'spreadBps')::int,
           (q->>'halted')::boolean, (q->>'depth')::bigint, (q->>'dayOpen')::bigint, (q->>'dayHigh')::bigint, (q->>'dayLow')::bigint
    from jsonb_array_elements(p->'quotes') q
  on conflict (ticker) do update set tick = excluded.tick, mid = excluded.mid, bid = excluded.bid, ask = excluded.ask,
    spread_bps = excluded.spread_bps, halted = excluded.halted, depth = excluded.depth,
    day_open = excluded.day_open, day_high = excluded.day_high, day_low = excluded.day_low;
  insert into jotos.market_ticks (ticker, tick, at, price)
    select t->>0, (t->>1)::bigint, to_timestamp((t->>2)::double precision / 1000), (t->>3)::bigint
    from jsonb_array_elements(p->'ticks') t
  on conflict do nothing;
  insert into jotos.candles (ticker, tick, at, o, h, l, c)
    select c->>0, (c->>1)::bigint, to_timestamp((c->>2)::double precision / 1000), (c->>3)::bigint, (c->>4)::bigint, (c->>5)::bigint, (c->>6)::bigint
    from jsonb_array_elements(p->'candles') c
  on conflict (ticker, tick) do update set h = excluded.h, l = excluded.l, c = excluded.c;
  insert into jotos.news (id, tick, at, article)
    select a->>'id', (a->>'tick')::bigint, to_timestamp((a->>'at')::double precision / 1000), a
    from jsonb_array_elements(p->'news') a
  on conflict (id) do nothing;
end $$;

-- One-time bootstrap: store the seed, warmed-up market and first season.
create function public.jotos_worker_init(p_secret text, p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform jotos.check_secret(p_secret);
  if exists (select 1 from jotos.world) then return jsonb_build_object('ok', false, 'reason', 'already_initialized'); end if;
  update jotos.secrets set seed = (p->>'seed')::bigint where id = 1;
  insert into jotos.seasons (id, starts_at, ends_at)
    values (p->'season'->>'id', to_timestamp((p->'season'->>'startMs')::double precision / 1000), to_timestamp((p->'season'->>'endMs')::double precision / 1000));
  insert into jotos.world (tick, last_tick_at, market, config, earnings, season_id)
    values ((p->>'tick')::bigint, to_timestamp((p->>'lastTickAt')::double precision / 1000), p->'market', p->'config', p->'earnings', p->'season'->>'id');
  perform jotos.write_market(p);
  insert into jotos.jobs (job_key, detail) values ('init', jsonb_build_object('tick', p->>'tick'));
  return jsonb_build_object('ok', true);
end $$;

-- Close the current season at its cutoff: rank, archive, trophies, destroy leftover cash, open the next season.
create function jotos.rollover(p_next jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare w jotos.world%rowtype; v_old jotos.seasons%rowtype; r record; v_field int; v_trophies text[]; v_start bigint;
        v_top_fame int;
begin
  select * into w from jotos.world where id = 1;
  select * into v_old from jotos.seasons where id = w.season_id;
  begin
    insert into jotos.jobs (job_key) values ('rollover:' || v_old.id);
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'reason', 'already_rolled');
  end;
  v_start := (w.config->>'startingCash')::bigint;
  select count(*) into v_field from jotos.accounts where season_id = v_old.id;
  select coalesce(max(fame), 0) into v_top_fame from jotos.accounts where season_id = v_old.id;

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
        format('You finished #%s of %s with P%s. A new week begins — everyone starts equal.', r.rk, v_field, to_char(r.nw / 100.0, 'FM999,999,999,990.00')),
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

-- Apply a batch of ticks computed by the worker. Optimistic concurrency on fromTick.
create function public.jotos_worker_apply(p_secret text, p jsonb)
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

revoke all on function public.jotos_worker_load(text), public.jotos_worker_init(text, jsonb), public.jotos_worker_apply(text, jsonb) from public;
-- The worker calls with the project's public key; the tick secret is the real gate.
grant execute on function public.jotos_worker_load(text), public.jotos_worker_init(text, jsonb), public.jotos_worker_apply(text, jsonb) to anon, service_role;
