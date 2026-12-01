-- JotOS: Jotter citizen rumours (templated, credited, transient). Mirrors RUMOR_RULES in src/engine/universe.ts.
create table if not exists jotos.rumors (
  id uuid primary key default gen_random_uuid(),
  ticker text not null,
  author_id uuid not null references jotos.profiles (id) on delete cascade,
  template int not null check (template between 0 and 7),
  created_at timestamptz not null default now(),
  created_tick bigint not null,
  applied_tick bigint
);
create index if not exists rumors_pending on jotos.rumors (created_at) where applied_tick is null;
create index if not exists rumors_author on jotos.rumors (author_id, created_tick);
create index if not exists rumors_ticker on jotos.rumors (ticker, created_tick);
alter table jotos.rumors enable row level security;

create or replace function public.jotos_post_rumor(p_ticker text, p_template int)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); w jotos.world%rowtype; v_acc jotos.accounts%rowtype; v_cost bigint := 2500000; v_tpd int;
begin
  if v_uid is null or not exists (select 1 from jotos.profiles where id = v_uid) then return jsonb_build_object('ok', false, 'error', 'no_citizen'); end if;
  if p_template is null or p_template < 0 or p_template > 7 then return jsonb_build_object('ok', false, 'error', 'bad_template'); end if;
  if not exists (select 1 from jotos.quotes where ticker = p_ticker) then return jsonb_build_object('ok', false, 'error', 'unknown_ticker'); end if;
  select * into w from jotos.world where id = 1;
  v_tpd := (w.config->>'ticksPerDay')::int;
  if (select count(*) from jotos.rumors where author_id = v_uid and created_tick > w.tick - v_tpd) >= 3 then
    return jsonb_build_object('ok', false, 'error', 'daily_limit');
  end if;
  if exists (select 1 from jotos.rumors where ticker = p_ticker and created_tick > w.tick - 60) then
    return jsonb_build_object('ok', false, 'error', 'ticker_cooldown');
  end if;
  select * into v_acc from jotos.accounts where id = jotos.ensure_account(v_uid) for update;
  if v_acc.cash < v_cost then return jsonb_build_object('ok', false, 'error', 'insufficient_funds'); end if;
  perform jotos.post(v_acc.season_id, v_acc.id, 'rumor', format('Jotter rumour: %s', p_ticker), p_ticker, w.tick,
    jsonb_build_array(jsonb_build_object('account', 'cash:' || v_acc.id, 'amount', -v_cost),
                      jsonb_build_object('account', 'sys:registry', 'amount', v_cost)));
  insert into jotos.rumors (ticker, author_id, template, created_tick) values (p_ticker, v_uid, p_template, w.tick);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.jotos_jotter_feed() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'posts', (select coalesce(jsonb_agg(x.article order by x.tick desc), '[]') from (
                select article, tick from jotos.news where article->>'headline' like 'Jotter buzz:%' order by tick desc limit 50) x),
    'myToday', (select count(*) from jotos.rumors r, jotos.world w where w.id = 1 and r.author_id = auth.uid()
                and r.created_tick > w.tick - (w.config->>'ticksPerDay')::int))
$$;

revoke all on function public.jotos_post_rumor(text, int), public.jotos_jotter_feed() from public;
grant execute on function public.jotos_post_rumor(text, int) to authenticated;
grant execute on function public.jotos_jotter_feed() to anon, authenticated;

do $$
declare v_def text; v_new text;
begin
  select pg_get_functiondef('public.jotos_worker_load(text)'::regprocedure) into v_def;
  if position('''rumors''' in v_def) = 0 then
    v_new := replace(v_def, $q$    'companyActions', $q$,
      $q$    'rumors', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'ticker', r.ticker, 'template', r.template, 'author', p.display_name) order by r.created_at), '[]')
               from jotos.rumors r join jotos.profiles p on p.id = r.author_id where r.applied_tick is null),
    'companyActions', $q$);
    if v_new = v_def then raise exception 'worker_load patch did not apply'; end if;
    execute v_new;
  end if;
  select pg_get_functiondef('public.jotos_worker_apply(text,jsonb)'::regprocedure) into v_def;
  if position('appliedRumors' in v_def) = 0 then
    v_new := replace(v_def, 'perform jotos.check_secret(p_secret);', $q$perform jotos.check_secret(p_secret);
  update jotos.rumors set applied_tick = coalesce((p->>'toTick')::bigint, 0)
    where applied_tick is null and id::text in (select jsonb_array_elements_text(coalesce(p->'appliedRumors', '[]'::jsonb)));$q$);
    if v_new = v_def then raise exception 'worker_apply patch did not apply'; end if;
    execute v_new;
  end if;
end $$;

revoke execute on all functions in schema jotos from public, anon, authenticated;
