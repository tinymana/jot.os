-- JotOS Friends Beta: in-game feedback. Readable only from the dashboard (RLS on, no grants).
create table if not exists jotos.feedback (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  profile_id uuid references jotos.profiles (id) on delete set null,
  kind text not null check (kind in ('bug', 'idea', 'other')),
  body text not null check (char_length(body) between 3 and 2000),
  context jsonb not null default '{}',
  status text not null default 'new'
);
alter table jotos.feedback enable row level security;
create index if not exists feedback_at_idx on jotos.feedback (at desc);

create or replace function public.jotos_send_feedback(p_kind text, p_text text, p_context jsonb default '{}')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_prof uuid; v_text text := btrim(coalesce(p_text, ''));
begin
  if p_kind not in ('bug', 'idea', 'other') then return jsonb_build_object('ok', false, 'error', 'bad_kind'); end if;
  if char_length(v_text) < 3 or char_length(v_text) > 2000 then return jsonb_build_object('ok', false, 'error', 'bad_length'); end if;
  select id into v_prof from jotos.profiles where id = v_uid;
  -- anti-spam: 5 per citizen per hour; 60 anonymous (offline demo) per hour overall
  if v_prof is not null and (select count(*) from jotos.feedback where profile_id = v_prof and at > now() - interval '1 hour') >= 5 then
    return jsonb_build_object('ok', false, 'error', 'rate_limited');
  end if;
  if v_prof is null and (select count(*) from jotos.feedback where profile_id is null and at > now() - interval '1 hour') >= 60 then
    return jsonb_build_object('ok', false, 'error', 'rate_limited');
  end if;
  insert into jotos.feedback (profile_id, kind, body, context)
  values (v_prof, p_kind, v_text, coalesce(p_context, '{}') - 'email' || jsonb_build_object('signedIn', v_uid is not null));
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.jotos_send_feedback(text, text, jsonb) from public;
grant execute on function public.jotos_send_feedback(text, text, jsonb) to anon, authenticated;

-- Include feedback in nightly backups.
do $$
declare v_def text; v_new text;
begin
  select pg_get_functiondef('jotos.backup_snapshot()'::regprocedure) into v_def;
  if position('''feedback''' in v_def) = 0 then
    v_new := replace(v_def, '''ledger_tx'',''ledger_entries'']', '''ledger_tx'',''ledger_entries'',''feedback'']');
    if v_new = v_def then raise exception 'backup patch did not apply'; end if;
    execute v_new;
  end if;
end $$;
