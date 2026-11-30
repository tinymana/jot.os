-- Remove a league when its last member leaves or is deleted; hand ownership on if the owner disappears.
create function jotos.league_member_gone() returns trigger language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from jotos.league_members where league_id = old.league_id) then
    delete from jotos.leagues where id = old.league_id;
  elsif (select owner_id from jotos.leagues where id = old.league_id) is null
     or (select owner_id from jotos.leagues where id = old.league_id) = old.profile_id then
    update jotos.leagues set owner_id = (select profile_id from jotos.league_members where league_id = old.league_id order by joined_at limit 1)
     where id = old.league_id;
  end if;
  return null;
end $$;
create trigger league_member_gone after delete on jotos.league_members for each row execute function jotos.league_member_gone();
revoke execute on all functions in schema jotos from public, anon, authenticated;
delete from jotos.leagues l where not exists (select 1 from jotos.league_members m where m.league_id = l.id);
