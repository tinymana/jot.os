-- JotOS: monthly rounds (A-015), automated round-end announcements, Top 100 All-Time BallerJottonians.

-- Player-facing round name, e.g. "December 2026" (month in which the round ends, LA time).
create function jotos.round_label(p_ends timestamptz) returns text language sql stable set search_path = '' as $$
  select to_char((p_ends - interval '1 second') at time zone 'America/Los_Angeles', 'FMMonth YYYY')
$$;

-- The round in progress becomes Round 1 and runs to midnight on 1 Jan 2027 (LA). Monthly rounds follow (R2027-01, …).
update jotos.seasons set ends_at = '2027-01-01 08:00:00+00' where id = 'S2026-11-29' and status = 'active';

-- Wording in the reset: week -> round, Weekly Champion -> Round Champion.
do $$
declare v_def text;
begin
  select pg_get_functiondef('jotos.rollover(jsonb)'::regprocedure) into v_def;
  v_def := replace(v_def, $q$'Season ' || v_old.id || ' has closed'$q$, $q$'The ' || jotos.round_label(v_old.ends_at) || ' round has closed'$q$);
  v_def := replace(v_def, 'A new week begins', 'A new round begins');
  v_def := replace(v_def, $q$'Weekly Champion'::text$q$, $q$'Round Champion'::text$q$);
  execute v_def;

  select pg_get_functiondef('jotos.award_season(text, bigint)'::regprocedure) into v_def;
  v_def := replace(v_def, $q$'Season ' || p_season || ' honours.'$q$, $q$jotos.round_label((select ends_at from jotos.seasons where id = p_season)) || ' round honours.'$q$);
  v_def := replace(v_def, $q$coalesce('Weekly Champion crowned: ' || v_champ || ' tops the Rich List', 'Season ' || p_season || ' closes')$q$,
                          $q$coalesce('Round Champion crowned: ' || v_champ || ' tops the ' || jotos.round_label((select ends_at from jotos.seasons where id = p_season)) || ' Rich List', 'The round closes')$q$);
  v_def := replace(v_def, $q$'Season ' || p_season || ' is in the books. The Republic salutes its winners — and a fresh week begins, with everyone starting equal.'$q$,
                          $q$'The ' || jotos.round_label((select ends_at from jotos.seasons where id = p_season)) || ' round is in the books. The Republic salutes its winners — and a fresh round begins, with everyone starting equal.'$q$);
  execute v_def;
end $$;

-- after_tick: price alerts, daily brief, automated round-end Times notices (7d/3d/24h/1h) and the 24h reminder.
create or replace function jotos.after_tick(p_season text) returns void language plpgsql set search_path = '' as $$
declare s jotos.seasons%rowtype; n record; v_label text; v_tick bigint;
begin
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

  insert into jotos.notifications (profile_id, kind, title, body, link)
  select a.profile_id, 'news', 'Daily Market Brief', nw.article->>'headline', '/app/times/article/' || nw.id
  from jotos.news nw
  join jotos.accounts a on a.season_id = p_season
  join jotos.profiles pr on pr.id = a.profile_id
  where nw.article->>'eventKind' = 'daily_brief' and nw.tick > (select tick from jotos.world where id = 1) - 3
    and coalesce((pr.settings->>'notifyBrief')::boolean, true)
    and not exists (select 1 from jotos.jobs j where j.job_key = 'brief:' || nw.id);
  insert into jotos.jobs (job_key)
  select 'brief:' || nw.id from jotos.news nw
  where nw.article->>'eventKind' = 'daily_brief' and nw.tick > (select tick from jotos.world where id = 1) - 3
  on conflict do nothing;

  select * into s from jotos.seasons where id = p_season;
  if not found or s.ends_at <= now() then return; end if;
  v_label := jotos.round_label(s.ends_at);
  select tick into v_tick from jotos.world where id = 1;

  -- the most urgent applicable notice only; less urgent ones are marked done so a late start doesn't spam
  for n in select * from (values ('1h', interval '1 hour', 'in 1 hour', 1), ('24h', interval '24 hours', 'in 24 hours', 2),
                                 ('3d', interval '3 days', 'in 3 days', 3), ('7d', interval '7 days', 'in 7 days', 4)) v(k, span, wording, ord)
           where s.ends_at - now() <= span order by ord limit 1 loop
    insert into jotos.jobs (job_key) values ('notice:' || p_season || ':' || n.k) on conflict do nothing;
    if found then
      insert into jotos.jobs (job_key)
        select 'notice:' || p_season || ':' || k from (values ('1h', 1), ('24h', 2), ('3d', 3), ('7d', 4)) w(k, ord) where ord > n.ord
        on conflict do nothing;
      insert into jotos.news (id, tick, at, article) values ('art_notice_' || p_season || '_' || n.k, v_tick, now(), jsonb_build_object(
        'id', 'art_notice_' || p_season || '_' || n.k, 'tick', v_tick, 'at', (extract(epoch from now()) * 1000)::bigint,
        'label', 'notice', 'section', 'markets', 'eventKind', 'round_notice', 'major', n.k in ('24h', '1h'), 'tickers', '[]'::jsonb,
        'headline', 'Treasury notice: the ' || v_label || ' round closes ' || n.wording,
        'dek', 'All balances, shares and possessions will be archived at midnight on the 1st (Los Angeles time). Every citizen then restarts with the same capital.',
        'body', jsonb_build_array(
          'The Treasury of Jottonia reminds all citizens that the ' || v_label || ' round ends ' || to_char(s.ends_at at time zone 'UTC', 'FMDay DD Mon YYYY HH24:MI') || ' UTC.',
          'At the cutoff, every portfolio is valued at the last market prices, final rankings are archived and the round''s honours are awarded.',
          'Your result counts toward the Top 100 All-Time BallerJottonians. Trophies, titles and achievements are yours forever; Spenn, shares and possessions are not.')))
      on conflict (id) do nothing;
    end if;
  end loop;

  if s.ends_at - now() <= interval '24 hours' then
    insert into jotos.jobs (job_key) values ('remind:' || p_season) on conflict do nothing;
    if found then
      insert into jotos.notifications (profile_id, kind, title, body, link)
      select a.profile_id, 'season', 'Round ends in 24 hours',
             'At midnight on the 1st (Los Angeles time) the ' || v_label || ' round is archived and everyone starts fresh.', '/app/richlist'
      from jotos.accounts a join jotos.profiles p on p.id = a.profile_id
      where a.season_id = p_season and coalesce((p.settings->>'notifySeason')::boolean, true);
    end if;
  end if;
end $$;

-- Awards now carry the round's end time (for "December 2026 round" labels).
create or replace function public.jotos_awards()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x order by x->>'endMs' desc), '[]') from (
    select jsonb_build_object('seasonId', s.season_id, 'endMs', (extract(epoch from se.ends_at) * 1000)::bigint, 'awards', jsonb_agg(jsonb_build_object(
             'id', s.award, 'title', jotos.award_title(s.award), 'winnerId', s.profile_id, 'winnerName', p.display_name,
             'isPlayer', s.profile_id = auth.uid(), 'value', s.value)
             order by array_position(array['tycoon','famous','trade','spender','active'], s.award))) x
    from jotos.season_awards s join jotos.profiles p on p.id = s.profile_id join jotos.seasons se on se.id = s.season_id
    where s.season_id in (select id from jotos.seasons order by starts_at desc limit 6)
    group by s.season_id, se.ends_at) y
$$;

-- Top 100 All-Time BallerJottonians: Ꞩ gained/lost across every archived round plus the live round.
create function public.jotos_all_time()
returns jsonb language sql stable security definer set search_path = '' as $$
  with w as (select (config->>'startingCash')::bigint as s, season_id from jotos.world where id = 1),
  past as (
    select ar.profile_id, count(*) as rounds, sum((ar.data->>'finalNetWorth')::bigint - w.s) as total,
           max((ar.data->>'finalNetWorth')::bigint - w.s) as best
    from jotos.archive ar cross join w group by ar.profile_id),
  live as (select a.profile_id, jotos.net_worth(a.id) - w.s as live from jotos.accounts a join w on a.season_id = w.season_id),
  everyone as (
    select p.id, p.display_name, p.avatar, p.active_title,
           coalesce(past.total, 0) + coalesce(live.live, 0) as total, coalesce(past.rounds, 0) as rounds,
           coalesce(past.best, 0) as best, coalesce(live.live, 0) as live
    from jotos.profiles p left join past on past.profile_id = p.id left join live on live.profile_id = p.id
    where past.profile_id is not null or live.profile_id is not null),
  ranked as (select e.*, rank() over (order by total desc) as rk from everyone e),
  rowsj as (
    select r.rk, jsonb_build_object('rank', r.rk, 'id', r.id, 'name', r.display_name, 'avatar', r.avatar, 'title', r.active_title,
             'isPlayer', r.id = auth.uid(), 'total', r.total, 'rounds', r.rounds, 'best', r.best, 'live', r.live) as j, r.id
    from ranked r)
  select jsonb_build_object(
    'rows', (select coalesce(jsonb_agg(j order by rk), '[]') from (select * from rowsj order by rk limit 100) t),
    'me', (select j from rowsj where id = auth.uid()))
$$;
revoke all on function public.jotos_all_time() from public;
grant execute on function public.jotos_all_time() to anon, authenticated;

update jotos.achievements set name = 'Round Veteran', description = 'Completed a monthly round.' where id = 'season_done';
update jotos.achievements set name = 'Round Champion', description = 'Finished a round #1 in net worth.' where id = 'champion';
update jotos.achievements set description = 'Reached 100 fame in a round.' where id = 'somebody';
update jotos.achievements set description = 'Grew net worth 10% in a single round.' where id = 'up10';

revoke execute on all functions in schema jotos from public, anon, authenticated;
