-- JotOS: Jotheby's auctions of one-of-a-kind lots (A-021). Mirrors AUCTION in src/engine/catalog.ts.
-- Lots live in the catalog with max_per_player = 0, so the store can never sell them.
insert into jotos.catalog (id, price, fame, resale_bps, max_per_player, slot, rent_bps) values
('lot_monocle',5000000,180,5000,0,null,0),
('lot_banknote',8000000,260,5000,0,null,0),
('lot_lionhead',12000000,380,5000,0,null,0),
('lot_meteor',16000000,500,5000,0,null,0),
('lot_quill',22000000,650,5000,0,null,0),
('lot_tiara',30000000,820,5000,0,null,0),
('lot_crownjewel',40000000,1000,5000,0,null,0),
('lot_portrait',50000000,1200,5000,0,null,0),
('lot_globe',65000000,1500,5000,0,null,0),
('lot_throne',80000000,1800,5000,0,null,0),
('lot_clock',100000000,2200,5000,0,null,0),
('lot_statue',130000000,2700,5000,0,null,0),
('lot_egg',160000000,3200,5000,0,null,0),
('lot_car',200000000,3800,5000,0,null,0),
('lot_map',250000000,4500,5000,0,null,0),
('lot_crown',350000000,6000,5000,0,null,0)
on conflict (id) do update set price = excluded.price, fame = excluded.fame, resale_bps = excluded.resale_bps, max_per_player = 0;

create table if not exists jotos.auction_lots (
  id uuid primary key default gen_random_uuid(),
  season_id text not null,
  item_id text not null references jotos.catalog (id),
  reserve bigint not null check (reserve > 0),
  opens_at timestamptz not null default now(),
  closes_at timestamptz not null,
  status text not null default 'open' check (status in ('open', 'sold', 'unsold', 'cancelled')),
  winner_id uuid references jotos.profiles (id) on delete set null,
  price bigint,
  settled_at timestamptz,
  unique (season_id, item_id)
);
create table if not exists jotos.auction_bids (
  id bigint generated always as identity primary key,
  lot_id uuid not null references jotos.auction_lots (id) on delete cascade,
  profile_id uuid not null references jotos.profiles (id) on delete cascade,
  amount bigint not null check (amount > 0),
  at timestamptz not null default now()
);
create index if not exists auction_bids_lot on jotos.auction_bids (lot_id, amount desc);
create index if not exists auction_lots_open on jotos.auction_lots (status, closes_at);
alter table jotos.auction_lots enable row level security;
alter table jotos.auction_bids enable row level security;

-- Three lots open, staggered ~8 h apart; affordable lots first, grander as the round goes on.
create or replace function jotos.auction_schedule(p_season text) returns void language plpgsql set search_path = '' as $$
declare v_open int; v_last timestamptz; v_item record; v_close timestamptz;
begin
  update jotos.auction_lots set status = 'cancelled', settled_at = now() where status = 'open' and season_id <> p_season;
  if (select ends_at from jotos.seasons where id = p_season) < now() + interval '8 hours' then return; end if;
  select count(*), max(closes_at) into v_open, v_last from jotos.auction_lots where status = 'open' and season_id = p_season;
  while v_open < 3 loop
    select c.id, c.price into v_item from jotos.catalog c
      where c.id like 'lot\_%' and not exists (select 1 from jotos.auction_lots l where l.season_id = p_season and l.item_id = c.id)
      order by c.price, md5(p_season || c.id) limit 1;
    exit when not found;
    v_close := least(now() + interval '24 hours', greatest(now(), coalesce(v_last, now())) + interval '8 hours');
    v_close := least(v_close, (select ends_at from jotos.seasons where id = p_season) - interval '5 minutes');
    insert into jotos.auction_lots (season_id, item_id, reserve, closes_at) values (p_season, v_item.id, v_item.price, v_close);
    v_last := v_close;
    v_open := v_open + 1;
  end loop;
end $$;

-- Close finished lots: the highest bidder who can still pay wins.
create or replace function jotos.auction_settle() returns void language plpgsql set search_path = '' as $$
declare l record; b record; a jotos.accounts%rowtype; w jotos.world%rowtype; v_fame int; v_sold boolean;
begin
  select * into w from jotos.world where id = 1;
  for l in select * from jotos.auction_lots where status = 'open' and closes_at <= now() order by closes_at for update skip locked loop
    v_sold := false;
    for b in select x.profile_id, max(x.amount) amount from jotos.auction_bids x where x.lot_id = l.id group by x.profile_id order by max(x.amount) desc loop
      select * into a from jotos.accounts where season_id = l.season_id and profile_id = b.profile_id for update;
      continue when not found or a.cash < b.amount;
      select fame into v_fame from jotos.catalog where id = l.item_id;
      perform jotos.post(a.season_id, a.id, 'auction', format('Jotheby''s: won %s', l.item_id), l.id::text, w.tick,
        jsonb_build_array(jsonb_build_object('account', 'cash:' || a.id, 'amount', -b.amount), jsonb_build_object('account', 'sys:auction', 'amount', b.amount)));
      insert into jotos.inventory (account_id, item_id, price_paid, fame_granted, equipped, purchased_tick) values (a.id, l.item_id, b.amount, v_fame, false, w.tick);
      update jotos.accounts set fame = fame + v_fame where id = a.id;
      update jotos.auction_lots set status = 'sold', winner_id = b.profile_id, price = b.amount, settled_at = now() where id = l.id;
      perform jotos.notify(b.profile_id, 'fill', 'You won at Jotheby''s', format('Hammer price Ꞩ%s · +%s fame.', to_char(b.amount / 100.0, 'FM999,999,990.00'), v_fame), '/app/jothebys');
      perform jotos.sample_equity(a.id);
      v_sold := true;
      exit;
    end loop;
    if not v_sold then update jotos.auction_lots set status = 'unsold', settled_at = now() where id = l.id; end if;
  end loop;
end $$;

create or replace function public.jotos_place_bid(p_lot uuid, p_amount bigint) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); l jotos.auction_lots%rowtype; v_top record; v_min bigint; a jotos.accounts%rowtype;
begin
  if v_uid is null or not exists (select 1 from jotos.profiles where id = v_uid) then return jsonb_build_object('ok', false, 'error', 'no_citizen'); end if;
  select * into l from jotos.auction_lots where id = p_lot for update;
  if not found or l.status <> 'open' or l.closes_at <= now() then return jsonb_build_object('ok', false, 'error', 'closed'); end if;
  if l.season_id <> (select season_id from jotos.world where id = 1) then return jsonb_build_object('ok', false, 'error', 'closed'); end if;
  select profile_id, amount into v_top from jotos.auction_bids where lot_id = l.id order by amount desc, at limit 1;
  if v_top.profile_id = v_uid then return jsonb_build_object('ok', false, 'error', 'already_leading'); end if;
  v_min := case when v_top.amount is null then l.reserve else ceil(v_top.amount * 1.05) end;
  if p_amount is null or p_amount < v_min then return jsonb_build_object('ok', false, 'error', 'too_low', 'min', v_min); end if;
  select * into a from jotos.accounts where id = jotos.ensure_account(v_uid);
  if a.cash < p_amount then return jsonb_build_object('ok', false, 'error', 'insufficient_funds'); end if;
  if (select count(*) from jotos.auction_bids where profile_id = v_uid and at > now() - interval '1 minute') >= 10 then
    return jsonb_build_object('ok', false, 'error', 'rate_limited');
  end if;
  insert into jotos.auction_bids (lot_id, profile_id, amount) values (l.id, v_uid, p_amount);
  if l.closes_at - now() < interval '5 minutes' then update jotos.auction_lots set closes_at = now() + interval '5 minutes' where id = l.id; end if;
  if v_top.profile_id is not null and v_top.profile_id <> v_uid then
    perform jotos.notify(v_top.profile_id, 'alert', 'Outbid at Jotheby''s', format('Someone bid Ꞩ%s. Bid again to stay in.', to_char(p_amount / 100.0, 'FM999,999,990.00')), '/app/jothebys');
  end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.jotos_auctions() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'open', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'itemId', l.item_id, 'reserve', l.reserve,
               'closesAt', (extract(epoch from l.closes_at) * 1000)::bigint,
               'top', (select amount from jotos.auction_bids b where b.lot_id = l.id order by amount desc, at limit 1),
               'leader', (select p.display_name from jotos.auction_bids b join jotos.profiles p on p.id = b.profile_id where b.lot_id = l.id order by amount desc, at limit 1),
               'leading', (select b.profile_id = auth.uid() from jotos.auction_bids b where b.lot_id = l.id order by amount desc, at limit 1),
               'bids', (select count(*) from jotos.auction_bids b where b.lot_id = l.id),
               'myBid', (select max(amount) from jotos.auction_bids b where b.lot_id = l.id and b.profile_id = auth.uid())) order by l.closes_at), '[]')
             from jotos.auction_lots l join jotos.world w on w.id = 1 and w.season_id = l.season_id where l.status = 'open'),
    'recent', (select coalesce(jsonb_agg(x.j order by x.settled_at desc), '[]') from (
               select jsonb_build_object('id', l.id, 'itemId', l.item_id, 'status', l.status, 'price', l.price, 'winner', p.display_name,
                 'mine', l.winner_id = auth.uid()) j, l.settled_at
               from jotos.auction_lots l left join jotos.profiles p on p.id = l.winner_id
               where l.status in ('sold', 'unsold') order by l.settled_at desc limit 12) x))
$$;

do $$
declare v_def text; v_new text;
begin
  select pg_get_functiondef('jotos.after_tick(text)'::regprocedure) into v_def;
  if position('auction_settle' in v_def) = 0 then
    v_new := replace(v_def, '  perform jotos.loan_upkeep(p_season);', '  perform jotos.loan_upkeep(p_season);' || chr(10) || '  perform jotos.auction_settle();' || chr(10) || '  perform jotos.auction_schedule(p_season);');
    if v_new = v_def then raise exception 'after_tick patch did not apply'; end if;
    execute v_new;
  end if;
  select pg_get_functiondef('jotos.backup_snapshot()'::regprocedure) into v_def;
  if position('auction_lots' in v_def) = 0 then
    v_new := replace(v_def, '''limit_orders'']', '''limit_orders'',''auction_lots'',''auction_bids'',''player_companies'',''rumors'']');
    if v_new = v_def then raise exception 'backup patch did not apply'; end if;
    execute v_new;
  end if;
end $$;

revoke all on function public.jotos_place_bid(uuid, bigint), public.jotos_auctions() from public;
grant execute on function public.jotos_place_bid(uuid, bigint) to authenticated;
grant execute on function public.jotos_auctions() to anon, authenticated;
revoke execute on all functions in schema jotos from public, anon, authenticated;
