-- JotOS Phase 3 market expansion: 1,000 listed companies across 11 sectors.
-- Lean market feed (compact quotes for every company, history only for tickers the client tracks).

-- Compact market feed. Companies: ticker -> [price, dayOpen, dayHigh, dayLow, haltedUntilTick, dayVolume, eps, prevDayOpen].
create or replace function public.jotos_market(p_since_tick bigint default -1, p_tickers text[] default '{}')
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare w jotos.world%rowtype; v_from bigint; v_candle_from bigint; v_season jotos.seasons%rowtype; v_t text[];
begin
  select * into w from jotos.world where id = 1;
  if not found then return jsonb_build_object('ready', false); end if;
  if p_since_tick = w.tick then
    return jsonb_build_object('ready', true, 'unchanged', true, 'tick', w.tick,
      'serverNow', (extract(epoch from now()) * 1000)::bigint, 'lastTickAt', (extract(epoch from w.last_tick_at) * 1000)::bigint);
  end if;
  select * into v_season from jotos.seasons where id = w.season_id;
  v_t := coalesce(p_tickers[1:60], '{}');
  v_from := case when p_since_tick < 0 then w.tick - 240 else greatest(p_since_tick, w.tick - 240) end;
  v_candle_from := case when p_since_tick < 0 then -1 else p_since_tick - (w.config->>'candleTicks')::int end;
  return jsonb_build_object(
    'ready', true,
    'serverNow', (extract(epoch from now()) * 1000)::bigint,
    'tick', w.tick,
    'lastTickAt', (extract(epoch from w.last_tick_at) * 1000)::bigint,
    'regime', w.market->'regime',
    'config', w.config,
    'earnings', w.earnings,
    'season', jsonb_build_object('id', v_season.id, 'startMs', (extract(epoch from v_season.starts_at) * 1000)::bigint,
                                 'endMs', (extract(epoch from v_season.ends_at) * 1000)::bigint),
    'q', (select jsonb_object_agg(k, jsonb_build_array(v->'price', v->'dayOpen', v->'dayHigh', v->'dayLow', v->'haltedUntilTick',
                                                       v->'dayVolume', v->'eps', v->'prevDayOpen'))
          from jsonb_each(w.market->'companies') e(k, v)),
    'ticks', (select coalesce(jsonb_object_agg(ticker, jsonb_build_object('t', ts, 'at', ats, 'p', ps)), '{}')
              from (select ticker, array_agg(tick order by tick) ts,
                           array_agg((extract(epoch from at) * 1000)::bigint order by tick) ats,
                           array_agg(price order by tick) ps
                    from jotos.market_ticks where ticker = any(v_t) and tick > v_from group by ticker) x),
    'candles', (select coalesce(jsonb_object_agg(ticker, cs), '{}')
                from (select ticker, jsonb_agg(jsonb_build_array(tick, (extract(epoch from at) * 1000)::bigint, o, h, l, c) order by tick) cs
                      from jotos.candles where ticker = any(v_t) and tick > v_candle_from
                        and tick > w.tick - (w.config->>'ticksPerDay')::int * 7 - 15
                      group by ticker) y),
    'news', (select coalesce(jsonb_agg(article order by tick desc, id desc), '[]')
             from (select article, tick, id from jotos.news
                   where tick > case when p_since_tick < 0 then -1 else p_since_tick end
                   order by tick desc, id desc limit 150) n)
  );
end $$;

-- Full chart history for up to 40 tickers (used when a citizen opens or starts tracking a stock).
create or replace function public.jotos_history(p_tickers text[])
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare w jotos.world%rowtype; v_t text[];
begin
  select * into w from jotos.world where id = 1;
  if not found then return jsonb_build_object('ticks', '{}'::jsonb, 'candles', '{}'::jsonb); end if;
  v_t := coalesce(p_tickers[1:40], '{}');
  return jsonb_build_object(
    'ticks', (select coalesce(jsonb_object_agg(ticker, jsonb_build_object('t', ts, 'at', ats, 'p', ps)), '{}')
              from (select ticker, array_agg(tick order by tick) ts,
                           array_agg((extract(epoch from at) * 1000)::bigint order by tick) ats,
                           array_agg(price order by tick) ps
                    from jotos.market_ticks where ticker = any(v_t) and tick > w.tick - 240 group by ticker) x),
    'candles', (select coalesce(jsonb_object_agg(ticker, cs), '{}')
                from (select ticker, jsonb_agg(jsonb_build_array(tick, (extract(epoch from at) * 1000)::bigint, o, h, l, c) order by tick) cs
                      from jotos.candles where ticker = any(v_t) and tick > w.tick - (w.config->>'ticksPerDay')::int * 7 - 15
                      group by ticker) y));
end $$;

revoke all on function public.jotos_market(bigint, text[]), public.jotos_history(text[]) from public;
grant execute on function public.jotos_market(bigint, text[]), public.jotos_history(text[]) to anon, authenticated;

-- Legacy feed (clients from before this release): keep it cheap by limiting history to the original 24 companies.
do $$
declare v_def text;
begin
  select pg_get_functiondef('public.jotos_snapshot(bigint)'::regprocedure) into v_def;
  v_def := replace(v_def, 'from jotos.market_ticks where tick > v_from group by ticker',
    $q$from jotos.market_ticks where tick > v_from and ticker = any(array['PXVT','QUIL','SPIL','BRZW','VRMF','GLTR','GLDF','TRIN','CRUM','LUXL','PNCA','CRNE','HIVE','FZZN','CHFR','YACH','JPLX','SPRK','VRCP','BUBL','GRIN','AGLS','GRSH','LIFT']) group by ticker$q$);
  v_def := replace(v_def, 'from jotos.candles where tick > v_candle_from',
    $q$from jotos.candles where ticker = any(array['PXVT','QUIL','SPIL','BRZW','VRMF','GLTR','GLDF','TRIN','CRUM','LUXL','PNCA','CRNE','HIVE','FZZN','CHFR','YACH','JPLX','SPRK','VRCP','BUBL','GRIN','AGLS','GRSH','LIFT']) and tick > v_candle_from$q$);
  execute v_def;
end $$;

create index if not exists market_ticks_tick_idx on jotos.market_ticks (tick);
create index if not exists candles_tick_idx on jotos.candles (tick);

-- The online Republic lists the first 1,000 companies of the universe (economy 0.3.0). The worker IPOs them on its next run.
update jotos.world set config = config || jsonb_build_object('universeSize', 1000, 'maxCandles', 700, 'version', '0.3.0') where id = 1;
