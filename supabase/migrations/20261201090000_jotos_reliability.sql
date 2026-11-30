-- JotOS reliability: public health check, nightly in-database backups of citizen data.

create table if not exists jotos.backups (
  id bigint generated always as identity primary key,
  taken_at timestamptz not null default now(),
  data jsonb not null
);
alter table jotos.backups enable row level security;

-- Health check used by the external watchdog (GitHub Actions) and handy for humans. No private data.
create or replace function public.jotos_health()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'ok', w.last_tick_at > now() - interval '5 minutes',
    'tick', w.tick,
    'lagSeconds', round(extract(epoch from now() - w.last_tick_at)),
    'round', w.season_id,
    'roundEndsAt', (select ends_at from jotos.seasons where id = w.season_id),
    'listed', (select count(*) from jotos.quotes),
    'economy', w.config->>'version',
    'lastBackupAt', (select max(taken_at) from jotos.backups))
  from jotos.world w where w.id = 1
$$;


-- Snapshot of everything a citizen owns or has earned (market data is reproducible from the seed and is not included).
create or replace function jotos.backup_snapshot() returns bigint language plpgsql set search_path = '' as $$
declare v jsonb; part jsonb; t text; v_id bigint;
begin
  v := jsonb_build_object('takenAt', now(), 'world', (select to_jsonb(w) - 'market' from jotos.world w where id = 1));
  foreach t in array array['profiles','seasons','accounts','positions','inventory','archive','season_awards','leagues',
                           'league_members','price_alerts','executions','ledger_tx','ledger_entries'] loop
    execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]''::jsonb) from jotos.%I x', t) into part;
    v := v || jsonb_build_object(t, part);
  end loop;
  insert into jotos.backups (data) values (v) returning id into v_id;
  delete from jotos.backups where taken_at < now() - interval '14 days';
  return v_id;
end $$;

revoke all on function public.jotos_health() from public;
grant execute on function public.jotos_health() to anon, authenticated;
revoke execute on all functions in schema jotos from public, anon, authenticated;

-- Nightly at 10:17 UTC (≈ 2am Los Angeles), keep 14 days.
select cron.schedule('jotos-backup', '17 10 * * *', 'select jotos.backup_snapshot()');
select jotos.backup_snapshot();
