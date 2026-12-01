-- Hard guard on season rollover: only at/after the published cutoff, and the next season must start there.
-- (Full function body re-created; see 20261130120200_jotos_worker.sql for the original.)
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


-- pg_cron: run the market worker every minute (pg_net posts the tick secret to the Edge Function).
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;
select cron.schedule('jotos-tick', '* * * * *', $cron$
  select net.http_post(
    url := 'https://epvpekylasvxoipxyvku.supabase.co/functions/v1/jotos-tick',
    headers := '{"Content-Type":"application/json"}'::jsonb,
    body := jsonb_build_object('secret', (select tick_secret from jotos.secrets where id = 1), 'apikey', 'sb_publishable_TLoH_YF1GCoDR4ts-hPLnQ_N12xZ-YT'),
    timeout_milliseconds := 30000)
$cron$);
