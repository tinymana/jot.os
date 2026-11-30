-- JotOS retention pack: divisions (promotion/relegation), rank-change alerts, public Citizen IDs.
-- Mirrors src/engine/divisions.ts.

alter table jotos.profiles add column if not exists division_tier int not null default 0 check (division_tier between 0 and 4);
alter table jotos.accounts add column if not exists division_tier int not null default 0;
alter table jotos.accounts add column if not exists division_group int not null default 0;
alter table jotos.accounts add column if not exists last_rank int;
alter table jotos.accounts add column if not exists last_rank_alert timestamptz;
alter table jotos.accounts add column if not exists division_result text;
alter table jotos.accounts add column if not exists division_rank int;
alter table jotos.accounts add column if not exists division_size int;
create index if not exists accounts_division_idx on jotos.accounts (season_id, division_tier, division_group);

create or replace function jotos.division_name(p_tier int) returns text language sql immutable set search_path = '' as $$
  select (array['Bronze','Silver','Gold','Platinum','Jottonia Elite'])[greatest(0, least(4, p_tier)) + 1]
$$;

-- New round accounts join a division of up to 30 in the citizen's tier.
create or replace function jotos.assign_division() returns trigger language plpgsql set search_path = '' as $$
begin
  select coalesce(division_tier, 0) into new.division_tier from jotos.profiles where id = new.profile_id;
  new.division_tier := coalesce(new.division_tier, 0);
  new.division_group := (select count(*) from jotos.accounts a where a.season_id = new.season_id and a.division_tier = new.division_tier) / 30;
  return new;
end $$;
drop trigger if exists accounts_assign_division on jotos.accounts;
create trigger accounts_assign_division before insert on jotos.accounts for each row execute function jotos.assign_division();

-- Backfill the running round (everyone starts in Bronze).
with x as (select id, (row_number() over (order by joined_at) - 1) / 30 as g from jotos.accounts where season_id = (select season_id from jotos.world where id = 1))
update jotos.accounts a set division_tier = 0, division_group = x.g from x where x.id = a.id;

-- Promotion / relegation at the end of a round (called by rollover before archiving).
create or replace function jotos.apply_divisions(p_season text) returns void language plpgsql set search_path = '' as $$
declare r record; v_band int; v_prom int; v_rel int; v_next int; v_res text;
begin
  for r in
    select a.id, a.profile_id, a.division_tier t,
           rank() over (partition by a.division_tier, a.division_group order by jotos.net_worth(a.id) desc) rk,
           count(*) over (partition by a.division_tier, a.division_group) sz,
           (a.trades > 0 or exists (select 1 from jotos.inventory i where i.account_id = a.id)
                         or exists (select 1 from jotos.positions x where x.account_id = a.id)) active
    from jotos.accounts a where a.season_id = p_season
  loop
    v_band := least(5, ceil(r.sz * 0.2)::int);
    v_prom := case when r.sz >= 2 then v_band else 0 end;
    v_rel := case when r.sz >= 6 then v_band else 0 end;
    if not r.active then v_next := greatest(0, r.t - 1);
    elsif r.rk <= v_prom and r.t < 4 then v_next := r.t + 1;
    elsif v_rel > 0 and r.rk > r.sz - v_rel and r.t > 0 then v_next := r.t - 1;
    else v_next := r.t; end if;
    v_res := case when v_next > r.t then 'promoted' when v_next < r.t then 'relegated' else 'stayed' end;
    update jotos.accounts set division_result = v_res, division_rank = r.rk, division_size = r.sz where id = r.id;
    update jotos.profiles set division_tier = v_next where id = r.profile_id;
  end loop;
end $$;

do $$
declare v_def text; v_new text;
begin
  select pg_get_functiondef('jotos.rollover(jsonb)'::regprocedure) into v_def;
  v_new := replace(v_def, 'v_awards := jotos.award_season(v_old.id, w.tick);',
                          'v_awards := jotos.award_season(v_old.id, w.tick);' || chr(10) || '  perform jotos.apply_divisions(v_old.id);');
  v_new := replace(v_new, $q$if r.nw::numeric / v_start - 1 >= 0.1 then v_trophies := v_trophies || 'Double-Digit Return'::text; end if;$q$,
    $q$if r.nw::numeric / v_start - 1 >= 0.1 then v_trophies := v_trophies || 'Double-Digit Return'::text; end if;
      if r.division_result = 'promoted' then v_trophies := v_trophies || ('Promoted to ' || jotos.division_name(r.division_tier + 1)); end if;$q$);
  v_new := replace(v_new, $q$'trades', r.trades,$q$,
    $q$'trades', r.trades, 'division', jsonb_build_object('tier', r.division_tier, 'rank', r.division_rank, 'size', r.division_size, 'outcome', coalesce(r.division_result, 'stayed')),$q$);
  v_new := replace(v_new, $q$with Ꞩ%s. A new round begins — everyone starts equal.', r.rk, v_field, to_char(r.nw / 100.0, 'FM999,999,999,990.00'))$q$,
    $q$with Ꞩ%s.%s A new round begins — everyone starts equal.', r.rk, v_field, to_char(r.nw / 100.0, 'FM999,999,999,990.00'),
        case r.division_result when 'promoted' then ' Promoted to ' || jotos.division_name(r.division_tier + 1) || '!'
                               when 'relegated' then ' Down to ' || jotos.division_name(r.division_tier - 1) || '.' else '' end)$q$);
  if (length(v_new) - length(v_def)) < 400 or position('apply_divisions' in v_new) = 0 or position('Promoted to' in v_new) = 0
     or position($q$'division', jsonb_build_object$q$ in v_new) = 0 or position('Down to' in v_new) = 0 then
    raise exception 'rollover patch did not apply cleanly';
  end if;
  execute v_new;

  select pg_get_functiondef('public.jotos_update_profile(jsonb)'::regprocedure) into v_def;
  if position('notifyRank' in v_def) = 0 then
    v_new := replace(v_def, '''notifySeason'', ''notifyBrief'')', '''notifySeason'', ''notifyBrief'', ''notifyRank'')');
    if v_new = v_def then raise exception 'settings whitelist patch did not apply'; end if;
    execute v_new;
  end if;
end $$;

-- Rank-change alert text (null when not worth a notification). Mirrors rankAlert() in divisions.ts.
create or replace function jotos.rank_alert(p_prev int, p_next int, p_size int, p_passed text, p_ahead text)
returns jsonb language plpgsql immutable set search_path = '' as $$
declare v_band int := least(5, ceil(p_size * 0.2)::int); v_prom int; v_rel int;
begin
  if p_prev is null or p_prev = p_next or p_prev < 1 or p_next < 1 then return null; end if;
  v_prom := case when p_size >= 2 then v_band else 0 end;
  v_rel := case when p_size >= 6 then v_band else 0 end;
  if p_next < p_prev then
    if p_next = 1 then return jsonb_build_object('title', 'You''re #1 in your division', 'body', coalesce('You overtook ' || p_passed || '. ', '') || 'Hold it to the end of the round.'); end if;
    if v_prom > 0 and p_next <= v_prom and p_prev > v_prom then return jsonb_build_object('title', 'Promotion zone: you''re #' || p_next, 'body', 'Finish here and you move up a division next round.'); end if;
    if v_rel > 0 and p_prev > p_size - v_rel and p_next <= p_size - v_rel then return jsonb_build_object('title', 'Out of the relegation zone (#' || p_next || ')', 'body', coalesce('You passed ' || p_passed || '.', 'Keep climbing.')); end if;
    if p_next <= 10 then return jsonb_build_object('title', 'You climbed to #' || p_next, 'body', coalesce('You passed ' || p_passed || '.', 'Up from #' || p_prev || '.')); end if;
    return null;
  end if;
  if p_prev = 1 then return jsonb_build_object('title', 'You lost the #1 spot', 'body', coalesce(p_ahead || ' is now leading your division.', 'You''re now #' || p_next || '.')); end if;
  if v_prom > 0 and p_prev <= v_prom and p_next > v_prom then return jsonb_build_object('title', 'Out of the promotion zone (#' || p_next || ')', 'body', coalesce(p_ahead || ' moved ahead of you.', 'Climb back before the round ends.')); end if;
  if v_rel > 0 and p_next > p_size - v_rel and p_prev <= p_size - v_rel then return jsonb_build_object('title', 'Relegation zone: you''re #' || p_next, 'body', 'Climb out before the round ends to keep your division.'); end if;
  return null;
end $$;

-- Every 15 ticks: update division ranks and send rank alerts (at most one per citizen per 30 minutes).
create or replace function jotos.rank_alerts(p_season text) returns void language plpgsql set search_path = '' as $$
declare r record; v_msg jsonb;
begin
  for r in
    with nw as (
      select a.id, a.profile_id, a.division_tier t, a.division_group g, a.last_rank, a.last_rank_alert, jotos.net_worth(a.id) v,
             p.display_name, coalesce((p.settings->>'notifyRank')::boolean, true) wants
      from jotos.accounts a join jotos.profiles p on p.id = a.profile_id where a.season_id = p_season)
    select nw.*, rank() over w rk, count(*) over (partition by t, g) sz,
           lag(display_name) over w ahead, lead(display_name) over w below
    from nw window w as (partition by t, g order by v desc)
  loop
    if r.last_rank is distinct from r.rk::int then
      update jotos.accounts set last_rank = r.rk where id = r.id;
      if r.last_rank is not null and r.wants and (r.last_rank_alert is null or r.last_rank_alert < now() - interval '30 minutes') then
        v_msg := jotos.rank_alert(r.last_rank, r.rk::int, r.sz::int, r.below, r.ahead);
        if v_msg is not null then
          perform jotos.notify(r.profile_id, 'season', v_msg->>'title', v_msg->>'body', '/app/richlist');
          update jotos.accounts set last_rank_alert = now() where id = r.id;
        end if;
      end if;
    end if;
  end loop;
end $$;

do $$
declare v_def text; v_new text;
begin
  select pg_get_functiondef('jotos.after_tick(text)'::regprocedure) into v_def;
  if position('rank_alerts' in v_def) = 0 then
    v_new := replace(v_def, '  select * into s from jotos.seasons where id = p_season;',
      '  if (select tick from jotos.world where id = 1) % 15 = 0 then perform jotos.rank_alerts(p_season); end if;' || chr(10) ||
      '  select * into s from jotos.seasons where id = p_season;');
    if v_new = v_def then raise exception 'after_tick patch did not apply'; end if;
    execute v_new;
  end if;
end $$;

-- My division this round.
create or replace function public.jotos_division() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); me jotos.accounts%rowtype; v_start bigint; v_size int; v_band int; v_rows jsonb; v_my int;
begin
  select a.* into me from jotos.accounts a join jotos.world w on w.season_id = a.season_id and w.id = 1 where a.profile_id = v_uid;
  if not found then return null; end if;
  select (config->>'startingCash')::bigint into v_start from jotos.world where id = 1;
  with m as (
    select a.profile_id, jotos.net_worth(a.id) nw, a.fame from jotos.accounts a
    where a.season_id = me.season_id and a.division_tier = me.division_tier and a.division_group = me.division_group),
  r as (select m.*, rank() over (order by nw desc, m.profile_id) rk from m)
  select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.display_name, 'isPlayer', p.id = v_uid, 'isDemo', false, 'avatar', p.avatar,
           'netWorth', r.nw, 'returnPct', r.nw::double precision / v_start - 1, 'fame', r.fame, 'title', p.active_title, 'rank', r.rk) order by r.rk),
         count(*), max(case when p.id = v_uid then r.rk end)
    into v_rows, v_size, v_my
  from r join jotos.profiles p on p.id = r.profile_id;
  v_band := least(5, ceil(v_size * 0.2)::int);
  return jsonb_build_object('tier', me.division_tier, 'name', jotos.division_name(me.division_tier), 'size', v_size,
    'promote', case when v_size >= 2 then v_band else 0 end, 'relegate', case when v_size >= 6 then v_band else 0 end,
    'myRank', v_my, 'rows', coalesce(v_rows, '[]'));
end $$;

-- Public Citizen ID: what other citizens can see. No email, no settings.
create or replace function public.jotos_profile(p_id uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare p jotos.profiles%rowtype; a jotos.accounts%rowtype; w jotos.world%rowtype; v_start bigint; v_nw bigint := 0; v_rank int; v_field int; v_past record;
begin
  select * into p from jotos.profiles where id = p_id;
  if not found then return null; end if;
  select * into w from jotos.world where id = 1;
  v_start := (w.config->>'startingCash')::bigint;
  select * into a from jotos.accounts where season_id = w.season_id and profile_id = p_id;
  select count(*) into v_field from jotos.accounts where season_id = w.season_id;
  if a.id is not null then
    v_nw := jotos.net_worth(a.id);
    select count(*) + 1 into v_rank from jotos.accounts x where x.season_id = w.season_id and jotos.net_worth(x.id) > v_nw;
  end if;
  select count(*) rounds, coalesce(sum((data->>'finalNetWorth')::bigint - v_start), 0) total, coalesce(max((data->>'finalNetWorth')::bigint - v_start), 0) best
    into v_past from jotos.archive where profile_id = p_id;
  return jsonb_build_object(
    'id', p.id, 'name', p.display_name, 'avatar', p.avatar, 'citizenNo', p.citizen_no, 'title', p.active_title, 'titles', to_jsonb(p.titles),
    'isPlayer', p.id = auth.uid(), 'isDemo', false, 'divisionTier', coalesce(a.division_tier, p.division_tier),
    'achievements', (select count(*) from jsonb_object_keys(p.achievements)),
    'round', jsonb_build_object('netWorth', v_nw, 'returnPct', case when a.id is null then 0 else v_nw::double precision / v_start - 1 end,
      'fame', coalesce(a.fame, 0), 'rank', v_rank, 'field', v_field, 'trades', coalesce(a.trades, 0)),
    'equipped', (select coalesce(jsonb_agg(jsonb_build_object('itemId', i.item_id, 'name', i.item_id, 'slot', c.slot)), '[]')
                 from jotos.inventory i join jotos.catalog c on c.id = i.item_id where i.account_id = a.id and i.equipped),
    'topHoldings', (select coalesce(jsonb_agg(jsonb_build_object('ticker', h.ticker, 'weight', h.v::double precision / nullif(v_nw, 0))), '[]') from (
                      select x.ticker, x.qty * q.mid v from jotos.positions x join jotos.quotes q on q.ticker = x.ticker
                      where x.account_id = a.id order by x.qty * q.mid desc limit 3) h),
    'bestTrade', (select jsonb_build_object('ticker', x.ticker, 'pnl', x.realized_pnl) from jotos.executions x
                  where x.account_id = a.id and x.realized_pnl > 0 order by x.realized_pnl desc limit 1),
    'trophies', (select coalesce(jsonb_object_agg(t, n), '{}') from (
                   select t, count(*) n from jotos.archive ar, jsonb_array_elements_text(ar.data->'trophies') t where ar.profile_id = p_id group by t) tt),
    'allTime', jsonb_build_object('total', v_past.total + case when a.id is null then 0 else v_nw - v_start end,
                                  'rounds', v_past.rounds, 'best', v_past.best));
end $$;

revoke all on function public.jotos_division(), public.jotos_profile(uuid) from public;
grant execute on function public.jotos_division(), public.jotos_profile(uuid) to anon, authenticated;
revoke execute on all functions in schema jotos from public, anon, authenticated;
