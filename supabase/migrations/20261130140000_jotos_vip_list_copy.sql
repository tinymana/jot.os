-- Player-facing rename: leagues are "VIP Lists" (notification copy only; schema unchanged).
create or replace function public.jotos_join_league(p_code text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_code text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g')); l jotos.leagues%rowtype;
begin
  if v_uid is null or not exists (select 1 from jotos.profiles where id = v_uid) then return jsonb_build_object('ok', false, 'error', 'no_citizen'); end if;
  select * into l from jotos.leagues where invite_code = v_code;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if exists (select 1 from jotos.league_members where league_id = l.id and profile_id = v_uid) then
    return jsonb_build_object('ok', true, 'league', jotos.league_json(l.id, v_uid));
  end if;
  if (select count(*) from jotos.league_members where league_id = l.id) >= 50 then return jsonb_build_object('ok', false, 'error', 'full'); end if;
  if (select count(*) from jotos.league_members where profile_id = v_uid) >= 10 then return jsonb_build_object('ok', false, 'error', 'too_many'); end if;
  insert into jotos.league_members (league_id, profile_id) values (l.id, v_uid);
  perform jotos.notify(l.owner_id, 'system', 'New VIP', (select display_name from jotos.profiles where id = v_uid) || ' got on your VIP List ' || l.name || '.', '/app/richlist/friends')
    where l.owner_id is not null and l.owner_id <> v_uid;
  return jsonb_build_object('ok', true, 'league', jotos.league_json(l.id, v_uid));
end $$;
