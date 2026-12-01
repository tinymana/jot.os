-- Supabase's default privileges grant EXECUTE on new public functions to anon/authenticated directly.
-- Citizen actions: signed-in only. Worker interface: anon only (the tick secret is the real gate).
revoke execute on function public.jotos_me(), public.jotos_register(text, jsonb), public.jotos_update_profile(jsonb),
  public.jotos_mark_read(text), public.jotos_mark_notifications_read(), public.jotos_place_order(text, text, bigint, text, bigint),
  public.jotos_buy_item(text, text), public.jotos_sell_item(uuid, text), public.jotos_toggle_equip(uuid) from anon;
revoke execute on function public.jotos_worker_load(text), public.jotos_worker_init(text, jsonb), public.jotos_worker_apply(text, jsonb) from authenticated;
-- Internal helpers in the private schema are never callable from the API.
revoke execute on all functions in schema jotos from public, anon, authenticated;
