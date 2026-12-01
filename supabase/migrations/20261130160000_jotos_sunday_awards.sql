-- JotOS: the Sunday reset as an event — weekly awards (+ Times story), recap stats in the archive,
-- and a daily market brief notification.

create table jotos.season_awards (
  season_id text not null references jotos.seasons,
  award text not null check (award in ('tycoon', 'famous', 'trade', 'spender', 'active')),
  profile_id uuid not null references jotos.profiles on delete cascade,
  value numeric not null,
  primary key (season_id, award)
);
alter table jotos.season_awards enable row level security;
revoke all on jotos.season_awards from public, anon, authenticated;

create function jotos.award_title(p text) returns text language sql immutable set search_path = '' as $$
  select case p when 'tycoon' then 'Top Tycoon' when 'famous' then 'Most Famous' when 'trade' then 'Best Trade'
                when 'spender' then 'Biggest Spender' when 'active' then 'Busiest Trader' else p end
$$;

-- Computes the week's honours among active citizens, stores them, congratulates winners and publishes a Times story.
create function jotos.award_season(p_season text, p_tick bigint) returns jsonb language plpgsql set search_path = '' as $$
declare v_body jsonb; v_champ text; v_awards jsonb;
begin
  with act as (
    select a.* from jotos.accounts a
    where a.season_id = p_season and (a.trades > 0 or exists (select 1 from jotos.inventory i where i.account_id = a.id)
                                       or exists (select 1 from jotos.positions x where x.account_id = a.id))),
  cand as (
    (select 'tycoon' award, profile_id, jotos.net_worth(id)::numeric v from act order by 3 desc limit 1)
    union all (select 'famous', profile_id, fame from act where fame > 0 order by fame desc limit 1)
    union all (select 'trade', a.profile_id, max(x.realized_pnl) from act a join jotos.executions x on x.account_id = a.id
               where x.realized_pnl > 0 group by a.profile_id order by 3 desc limit 1)
    union all (select 'spender', a.profile_id, sum(-e.amount) from act a join jotos.ledger_tx t on t.account_id = a.id and t.kind = 'purchase'
               join jotos.ledger_entries e on e.tx_id = t.id and e.account = 'cash:' || a.id group by a.profile_id order by 3 desc limit 1)
    union all (select 'active', profile_id, trades from act where trades > 0 order by trades desc limit 1))
  insert into jotos.season_awards (season_id, award, profile_id, value)
  select p_season, award, profile_id, v from cand where v > 0
  on conflict do nothing;

  select jsonb_agg(jsonb_build_object('award', s.award, 'title', jotos.award_title(s.award), 'name', p.display_name, 'value', s.value)
                   order by array_position(array['tycoon','famous','trade','spender','active'], s.award))
    into v_awards
  from jotos.season_awards s join jotos.profiles p on p.id = s.profile_id where s.season_id = p_season;
  if v_awards is null then return '[]'; end if;

  insert into jotos.notifications (profile_id, kind, title, body, link)
  select s.profile_id, 'achievement', 'You won ' || jotos.award_title(s.award) || '!', 'Season ' || p_season || ' honours.', '/app/richlist/archive'
  from jotos.season_awards s where s.season_id = p_season;

  select p.display_name into v_champ from jotos.season_awards s join jotos.profiles p on p.id = s.profile_id
   where s.season_id = p_season and s.award = 'tycoon';
  select jsonb_agg(format('%s: %s (%s).', a->>'title', a->>'name',
           case a->>'award' when 'famous' then '★ ' || to_char((a->>'value')::numeric, 'FM999,999,990')
                            when 'active' then (a->>'value') || ' trades'
                            else 'Ꞩ' || to_char((a->>'value')::numeric / 100, 'FM999,999,999,990.00') end))
    into v_body from jsonb_array_elements(v_awards) a;
  v_body := v_body || to_jsonb('Fortunes reset at midnight. Glory, however, is forever: trophies and titles stay in the Hall of Fame.'::text);

  insert into jotos.news (id, tick, at, article) values ('art_awards_' || p_season, p_tick, now(), jsonb_build_object(
    'id', 'art_awards_' || p_season, 'tick', p_tick, 'at', (extract(epoch from now()) * 1000)::bigint,
    'label', 'brief', 'section', 'markets', 'eventKind', 'season_awards', 'major', true, 'tickers', '[]'::jsonb,
    'headline', coalesce('Weekly Champion crowned: ' || v_champ || ' tops the Rich List', 'Season ' || p_season || ' closes'),
    'dek', 'Season ' || p_season || ' is in the books. The Republic salutes its winners — and a fresh week begins, with everyone starting equal.',
    'body', v_body)) on conflict (id) do nothing;
  return v_awards;
end $$;

create or replace function jotos.rollover(p_next jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare w jotos.world%rowtype; v_old jotos.seasons%rowtype; r record; v_field int; v_trophies text[]; v_start bigint; v_awards jsonb;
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

  v_awards := jotos.award_season(v_old.id, w.tick);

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
        'trades', r.trades,
        'bestTrade', (select jsonb_build_object('ticker', x.ticker, 'pnl', x.realized_pnl) from jotos.executions x
                      where x.account_id = r.id and x.realized_pnl > 0 order by x.realized_pnl desc limit 1),
        'biggestPurchase', (select jsonb_build_object('itemId', i.item_id, 'name', i.item_id, 'price', i.price_paid) from jotos.inventory i
                            where i.account_id = r.id order by i.price_paid desc limit 1))) on conflict do nothing;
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
  return jsonb_build_object('ok', true, 'closed', v_old.id, 'opened', p_next->>'id', 'field', v_field, 'awards', v_awards);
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

  -- daily market brief: one notification per brief to citizens playing this season (opt-out: notifyBrief)
  insert into jotos.notifications (profile_id, kind, title, body, link)
  select a.profile_id, 'news', 'Daily Market Brief', n.article->>'headline', '/app/times/article/' || n.id
  from jotos.news n
  join jotos.accounts a on a.season_id = p_season
  join jotos.profiles pr on pr.id = a.profile_id
  where n.article->>'eventKind' = 'daily_brief' and n.tick > (select tick from jotos.world where id = 1) - 3
    and coalesce((pr.settings->>'notifyBrief')::boolean, true)
    and not exists (select 1 from jotos.jobs j where j.job_key = 'brief:' || n.id);
  insert into jotos.jobs (job_key)
  select 'brief:' || n.id from jotos.news n
  where n.article->>'eventKind' = 'daily_brief' and n.tick > (select tick from jotos.world where id = 1) - 3
  on conflict do nothing;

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

create function public.jotos_awards()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x order by x->>'seasonId' desc), '[]') from (
    select jsonb_build_object('seasonId', s.season_id, 'awards', jsonb_agg(jsonb_build_object(
             'id', s.award, 'title', jotos.award_title(s.award), 'winnerId', s.profile_id, 'winnerName', p.display_name,
             'isPlayer', s.profile_id = auth.uid(), 'value', s.value)
             order by array_position(array['tycoon','famous','trade','spender','active'], s.award))) x
    from jotos.season_awards s join jotos.profiles p on p.id = s.profile_id
    where s.season_id in (select id from jotos.seasons order by starts_at desc limit 6)
    group by s.season_id) y
$$;
revoke all on function public.jotos_awards() from public;
grant execute on function public.jotos_awards() to anon, authenticated;

-- allow the new notification setting
do $$
declare v_def text;
begin
  select pg_get_functiondef('public.jotos_update_profile(jsonb)'::regprocedure) into v_def;
  if position('notifyBrief' in v_def) = 0 then
    execute replace(v_def, '''quietHours'', ''notifySeason'')', '''quietHours'', ''notifySeason'', ''notifyBrief'')');
  end if;
end $$;

revoke execute on all functions in schema jotos from public, anon, authenticated;
