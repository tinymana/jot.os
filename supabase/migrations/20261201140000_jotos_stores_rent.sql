-- JotOS: Jot Motors / Marina / Jotbnb items and daily property rent (A-021).
alter table jotos.catalog add column if not exists rent_bps int not null default 0 check (rent_bps >= 0);

insert into jotos.catalog (id, price, fame, resale_bps, max_per_player, slot, rent_bps) values
('itm_tee',4500,1,2000,5,'outfit',0),
('itm_tracksuit',85000,8,3000,3,'outfit',0),
('itm_suit',1800000,60,4000,3,'outfit',0),
('itm_chain',1250000,50,8500,5,'neck',0),
('itm_grill',4200000,120,6000,2,null,0),
('itm_watch_steel',980000,30,7500,3,'wrist',0),
('itm_watch_gold',18500000,400,8000,2,'wrist',0),
('itm_phone_case',240000,15,5000,3,'phone',0),
('itm_tv',2400000,45,4500,2,null,0),
('itm_throne',3200000,70,5000,2,null,0),
('itm_aquarium',9600000,180,5500,1,null,0),
('itm_painting',14000000,260,9000,1,null,0),
('itm_sculpture',62000000,900,9000,1,null,0),
('itm_scooter',650000,20,5000,2,'ride',0),
('itm_coupe',24000000,420,7000,2,'ride',0),
('itm_yacht',480000000,3500,7500,1,null,0),
('itm_penthouse',220000000,2000,9200,1,'home',15),
('itm_island',950000000,6000,9000,1,'home',20),
('itm_star',150000,10,0,3,null,0),
('itm_moon',2500000000,15000,6000,1,null,0),
('itm_sneakers',320000,18,3500,3,null,0),
('itm_furcoat',6400000,140,4000,2,'outfit',0),
('itm_cufflinks',550000,22,7000,3,null,0),
('itm_tiara',31000000,600,8500,1,null,0),
('itm_watch_smart',120000,6,4000,2,'wrist',0),
('itm_jotphone_gold',4800000,110,6000,1,'phone',0),
('itm_vr',1500000,35,4500,1,null,0),
('itm_bathtub',7800000,150,5500,1,null,0),
('itm_chandelier',12000000,210,6000,1,null,0),
('itm_sculpture_cat',4500000,90,8000,1,null,0),
('itm_mural',26000000,380,5000,1,null,0),
('itm_jetski',3800000,85,6000,2,'ride',0),
('itm_classic',42000000,640,9000,1,'ride',0),
('itm_helicopter',160000000,1600,7500,1,'ride',0),
('itm_speedboat',18000000,300,7000,1,null,0),
('itm_submarine',320000000,2600,7000,1,null,0),
('itm_condo',65000000,700,9200,1,'home',15),
('itm_castle',650000000,4400,8800,1,'home',25),
('itm_gold_toilet',9500000,200,8500,1,null,0),
('itm_rocket_ticket',75000000,1100,0,1,null,0),
('itm_citymouse',2800000,40,6500,3,'ride',0),
('itm_limo',18000000,260,6800,2,'ride',0),
('itm_v12',85000000,980,7200,2,'ride',0),
('itm_parade',110000000,1200,7500,1,'ride',0),
('itm_hypercar',240000000,2600,7000,1,'ride',0),
('itm_tourer',380000000,3600,8800,1,'ride',0),
('itm_dinghy',900000,18,4000,3,null,0),
('itm_catamaran',32000000,420,7000,2,null,0),
('itm_partybus',56000000,640,6500,1,null,0),
('itm_nightclub',260000000,2400,7200,1,null,0),
('itm_gigayacht',1800000000,9000,7500,1,null,0),
('itm_studio',12000000,60,8500,3,'home',30),
('itm_townhouse',48000000,300,8500,2,'home',32),
('itm_lighthouse',85000000,520,8500,1,'home',30),
('itm_mansion',350000000,1800,8400,1,'home',34),
('itm_airshiphotel',1200000000,5200,8200,1,'home',40)
on conflict (id) do update set price = excluded.price, fame = excluded.fame, resale_bps = excluded.resale_bps, max_per_player = excluded.max_per_player, slot = excluded.slot, rent_bps = excluded.rent_bps;

create or replace function jotos.pay_rent(p_season text) returns void language plpgsql set search_path = '' as $$
declare w jotos.world%rowtype; v_day bigint; r record;
begin
  select * into w from jotos.world where id = 1;
  v_day := w.tick / (w.config->>'ticksPerDay')::int;
  insert into jotos.jobs (job_key) values ('rent:' || p_season || ':' || v_day) on conflict do nothing;
  if not found then return; end if;
  for r in
    select a.id, a.season_id, a.profile_id, sum(floor(i.price_paid::numeric * c.rent_bps / 10000))::bigint as rent,
           coalesce((p.settings->>'notifyDividends')::boolean, true) as wants
    from jotos.inventory i join jotos.catalog c on c.id = i.item_id join jotos.accounts a on a.id = i.account_id join jotos.profiles p on p.id = a.profile_id
    where a.season_id = p_season and c.rent_bps > 0
    group by a.id, a.season_id, a.profile_id, p.settings
  loop
    continue when r.rent <= 0;
    perform jotos.post(r.season_id, r.id, 'rent', 'Jotbnb rent', null, w.tick,
      jsonb_build_array(jsonb_build_object('account', 'sys:tenants', 'amount', -r.rent), jsonb_build_object('account', 'cash:' || r.id, 'amount', r.rent)));
    if r.wants then perform jotos.notify(r.profile_id, 'dividend', 'Rent collected', format('Ꞩ%s from your properties', to_char(r.rent / 100.0, 'FM999,999,990.00')), '/app/jotbnb'); end if;
  end loop;
end $$;

do $$
declare v_def text; v_new text;
begin
  select pg_get_functiondef('jotos.after_tick(text)'::regprocedure) into v_def;
  if position('pay_rent' in v_def) = 0 then
    v_new := replace(v_def, '  perform jotos.check_limit_orders(p_season);', '  perform jotos.check_limit_orders(p_season);' || chr(10) || '  perform jotos.pay_rent(p_season);');
    if v_new = v_def then raise exception 'after_tick patch did not apply'; end if;
    execute v_new;
  end if;
end $$;

revoke execute on all functions in schema jotos from public, anon, authenticated;
