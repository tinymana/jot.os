-- JotOS: player-founded companies (online rounds). Mirrors FOUNDING in src/engine/universe.ts.

create table if not exists jotos.reserved_names (ticker text primary key, name text not null);
create unique index if not exists reserved_names_name on jotos.reserved_names (name);
alter table jotos.reserved_names enable row level security;

create table if not exists jotos.player_companies (
  ticker text primary key check (ticker ~ '^[A-Z]{3,4}$'),
  season_id text not null,
  name text not null check (char_length(name) between 3 and 28),
  sector text not null,
  industry text not null check (char_length(industry) between 2 and 40),
  tagline text not null default '' check (char_length(tagline) <= 80),
  founder_id uuid not null references jotos.profiles (id) on delete cascade,
  dividend text not null default 'none' check (dividend in ('none', 'low', 'high')),
  status text not null default 'listed' check (status in ('listed', 'bankrupt', 'closed')),
  founded_at timestamptz not null default now(),
  founded_tick bigint not null,
  last_launch_tick bigint,
  closed_at timestamptz
);
create unique index if not exists player_companies_name on jotos.player_companies (season_id, lower(name));
create unique index if not exists player_companies_founder on jotos.player_companies (season_id, founder_id);
alter table jotos.player_companies enable row level security;

create table if not exists jotos.company_actions (
  id uuid primary key default gen_random_uuid(),
  ticker text not null references jotos.player_companies (ticker) on delete cascade,
  action text not null check (action in ('launch')),
  requested_at timestamptz not null default now(),
  requested_tick bigint not null,
  applied_tick bigint
);
create index if not exists company_actions_pending on jotos.company_actions (ticker) where applied_tick is null;
alter table jotos.company_actions enable row level security;

-- Found a company: Ꞩ50,000 fee (destroyed) + Ꞩ200,000 converted into 20,000 founder shares at Ꞩ10.00.
create or replace function public.jotos_found_company(p_name text, p_ticker text, p_sector text, p_industry text, p_tagline text, p_dividend text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_acc jotos.accounts%rowtype; w jotos.world%rowtype; v_name text := btrim(coalesce(p_name, ''));
  v_ticker text := upper(btrim(coalesce(p_ticker, ''))); v_fee bigint := 5000000; v_stake bigint := 20000000; v_ipo bigint := 1000; v_shares bigint;
  v_spread bigint;
begin
  if v_uid is null or not exists (select 1 from jotos.profiles where id = v_uid) then return jsonb_build_object('ok', false, 'error', 'no_citizen'); end if;
  if char_length(v_name) < 3 or char_length(v_name) > 28 or v_name !~ '^[A-Za-z0-9 &.''-]+$' then return jsonb_build_object('ok', false, 'error', 'bad_name'); end if;
  if v_ticker !~ '^[A-Z]{3,4}$' then return jsonb_build_object('ok', false, 'error', 'bad_ticker'); end if;
  if p_sector not in ('technology','healthcare','finance','consumer','staples','communication','industrial','energy','materials','utilities','realestate') then
    return jsonb_build_object('ok', false, 'error', 'bad_sector');
  end if;
  if p_dividend not in ('none', 'low', 'high') then return jsonb_build_object('ok', false, 'error', 'bad_dividend'); end if;
  select * into w from jotos.world where id = 1 for share;
  select * into v_acc from jotos.accounts where id = jotos.ensure_account(v_uid) for update;
  if exists (select 1 from jotos.reserved_names where ticker = v_ticker) or exists (select 1 from jotos.quotes where ticker = v_ticker)
     or exists (select 1 from jotos.player_companies where ticker = v_ticker) then
    return jsonb_build_object('ok', false, 'error', 'ticker_taken');
  end if;
  if exists (select 1 from jotos.reserved_names where name = lower(v_name))
     or exists (select 1 from jotos.player_companies where season_id = w.season_id and lower(name) = lower(v_name)) then
    return jsonb_build_object('ok', false, 'error', 'name_taken');
  end if;
  if exists (select 1 from jotos.player_companies where season_id = w.season_id and founder_id = v_uid) then
    return jsonb_build_object('ok', false, 'error', 'one_per_round');
  end if;
  if (select count(*) from jotos.player_companies where season_id = w.season_id) >= 50 then
    return jsonb_build_object('ok', false, 'error', 'exchange_full');
  end if;
  if w.season_id is null or (select ends_at from jotos.seasons where id = w.season_id) < now() + interval '1 day' then
    return jsonb_build_object('ok', false, 'error', 'round_ending');
  end if;
  if v_acc.cash < v_fee + v_stake then return jsonb_build_object('ok', false, 'error', 'insufficient_funds'); end if;
  v_shares := v_stake / v_ipo;

  perform jotos.post(v_acc.season_id, v_acc.id, 'company_fee', format('Registration fee: %s (%s)', v_name, v_ticker), v_ticker, w.tick,
    jsonb_build_array(jsonb_build_object('account', 'cash:' || v_acc.id, 'amount', -v_fee),
                      jsonb_build_object('account', 'sys:registry', 'amount', v_fee)));
  perform jotos.post(v_acc.season_id, v_acc.id, 'trade_buy', format('Founder shares: %s %s @ %s', v_shares, v_ticker, v_ipo), v_ticker, w.tick,
    jsonb_build_array(jsonb_build_object('account', 'cash:' || v_acc.id, 'amount', -v_stake),
                      jsonb_build_object('account', 'sys:market', 'amount', v_stake)));
  insert into jotos.player_companies (ticker, season_id, name, sector, industry, tagline, founder_id, dividend, founded_tick)
    values (v_ticker, w.season_id, v_name, p_sector, left(btrim(coalesce(p_industry, 'General')), 40), left(btrim(coalesce(p_tagline, '')), 80), v_uid, p_dividend, w.tick);
  insert into jotos.positions (account_id, ticker, qty, cost_basis) values (v_acc.id, v_ticker, v_shares, v_stake);
  -- provisional quote so the stock is tradable right away; the market worker takes over on its next tick
  v_spread := greatest(1, round(v_ipo * 0.0025));
  insert into jotos.quotes (ticker, tick, mid, bid, ask, spread_bps, halted, depth, day_open, day_high, day_low)
    values (v_ticker, w.tick, v_ipo, v_ipo - v_spread, v_ipo + v_spread, 50, false, 300000000, v_ipo, v_ipo, v_ipo)
    on conflict (ticker) do nothing;
  update jotos.accounts set trades = trades + 1 where id = v_acc.id;
  perform jotos.notify(v_uid, 'fill', format('You founded %s (%s)', v_name, v_ticker),
    format('%s founder shares at Ꞩ10.00. It lists on the Jottonia Exchange within a minute.', v_shares), '/app/robinu/stock/' || v_ticker);
  perform jotos.sample_equity(v_acc.id);
  return jsonb_build_object('ok', true, 'ticker', v_ticker);
end $$;

-- Founder desk: announce a product (Ꞩ20,000, once per market day). The outcome is decided by the market worker.
create or replace function public.jotos_company_action(p_ticker text, p_action text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); c jotos.player_companies%rowtype; w jotos.world%rowtype; v_acc jotos.accounts%rowtype; v_cost bigint := 2000000;
begin
  select * into w from jotos.world where id = 1;
  select * into c from jotos.player_companies where ticker = upper(p_ticker) and season_id = w.season_id and status = 'listed' for update;
  if not found or c.founder_id is distinct from v_uid then return jsonb_build_object('ok', false, 'error', 'not_founder'); end if;
  if p_action <> 'launch' then return jsonb_build_object('ok', false, 'error', 'bad_action'); end if;
  if c.last_launch_tick is not null and w.tick - c.last_launch_tick < (w.config->>'ticksPerDay')::int then
    return jsonb_build_object('ok', false, 'error', 'cooldown', 'readyInTicks', (w.config->>'ticksPerDay')::int - (w.tick - c.last_launch_tick));
  end if;
  select * into v_acc from jotos.accounts where id = jotos.ensure_account(v_uid) for update;
  if v_acc.cash < v_cost then return jsonb_build_object('ok', false, 'error', 'insufficient_funds'); end if;
  perform jotos.post(v_acc.season_id, v_acc.id, 'company_fee', format('Product announcement: %s', c.ticker), c.ticker, w.tick,
    jsonb_build_array(jsonb_build_object('account', 'cash:' || v_acc.id, 'amount', -v_cost),
                      jsonb_build_object('account', 'sys:registry', 'amount', v_cost)));
  update jotos.player_companies set last_launch_tick = w.tick where ticker = c.ticker;
  insert into jotos.company_actions (ticker, action, requested_tick) values (c.ticker, 'launch', w.tick);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.jotos_set_dividend(p_ticker text, p_policy text)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if p_policy not in ('none', 'low', 'high') then return jsonb_build_object('ok', false, 'error', 'bad_dividend'); end if;
  update jotos.player_companies set dividend = p_policy
  where ticker = upper(p_ticker) and founder_id = auth.uid() and status = 'listed' and season_id = (select season_id from jotos.world where id = 1);
  if not found then return jsonb_build_object('ok', false, 'error', 'not_founder'); end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.jotos_player_companies() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('ticker', c.ticker, 'name', c.name, 'sector', c.sector, 'industry', c.industry, 'tagline', c.tagline,
           'founderId', c.founder_id, 'founderName', p.display_name, 'dividend', c.dividend, 'foundedYear', extract(year from c.founded_at)::int,
           'lastLaunchTick', c.last_launch_tick, 'isMine', c.founder_id = auth.uid()) order by c.founded_at), '[]')
  from jotos.player_companies c join jotos.profiles p on p.id = c.founder_id join jotos.world w on w.id = 1 and w.season_id = c.season_id
  where c.status = 'listed'
$$;

revoke all on function public.jotos_found_company(text, text, text, text, text, text), public.jotos_company_action(text, text),
  public.jotos_set_dividend(text, text), public.jotos_player_companies() from public;
grant execute on function public.jotos_found_company(text, text, text, text, text, text), public.jotos_company_action(text, text),
  public.jotos_set_dividend(text, text) to authenticated;
grant execute on function public.jotos_player_companies() to anon, authenticated;

-- Worker load: this round's listed companies + pending founder actions.
do $$
declare v_def text; v_new text;
begin
  select pg_get_functiondef('public.jotos_worker_load(text)'::regprocedure) into v_def;
  if position('playerCompanies' in v_def) = 0 then
    v_new := replace(v_def, $q$    'pressure', (select coalesce(jsonb_object_agg(e.ticker, e.flow), '{}') from ($q$,
      $q$    'playerCompanies', (select coalesce(jsonb_agg(jsonb_build_object('ticker', c.ticker, 'name', c.name, 'sector', c.sector, 'industry', c.industry,
                       'tagline', c.tagline, 'founderId', c.founder_id, 'founderName', p.display_name, 'dividend', c.dividend,
                       'foundedYear', extract(year from c.founded_at)::int) order by c.founded_at), '[]')
                       from jotos.player_companies c join jotos.profiles p on p.id = c.founder_id
                       where c.season_id = w.season_id and c.status = 'listed'),
    'companyActions', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'ticker', a.ticker, 'action', a.action) order by a.requested_at), '[]')
                       from jotos.company_actions a where a.applied_tick is null),
    'pressure', (select coalesce(jsonb_object_agg(e.ticker, e.flow), '{}') from ($q$);
    if v_new = v_def then raise exception 'worker_load patch did not apply'; end if;
    execute v_new;
  end if;

  -- Worker apply: mark actions done; delisted companies close, their shares and orders are void, quotes removed.
  select pg_get_functiondef('public.jotos_worker_apply(text,jsonb)'::regprocedure) into v_def;
  if position('appliedActions' in v_def) = 0 then
    v_new := replace(v_def, 'perform jotos.check_secret(p_secret);', $q$perform jotos.check_secret(p_secret);
  update jotos.company_actions set applied_tick = coalesce((p->>'toTick')::bigint, 0)
    where applied_tick is null and id::text in (select jsonb_array_elements_text(coalesce(p->'appliedActions', '[]'::jsonb)));
  if jsonb_array_length(coalesce(p->'delisted', '[]'::jsonb)) > 0 then
    update jotos.player_companies set status = case when season_id = (select season_id from jotos.world where id = 1) then 'bankrupt' else 'closed' end, closed_at = now()
      where status = 'listed' and ticker in (select jsonb_array_elements_text(p->'delisted'));
    delete from jotos.positions where ticker in (select jsonb_array_elements_text(p->'delisted'))
      and ticker not in (select ticker from jotos.reserved_names);
    update jotos.limit_orders set status = 'cancelled', note = 'delisted', closed_at = now()
      where status = 'open' and ticker in (select jsonb_array_elements_text(p->'delisted'));
    delete from jotos.quotes where ticker in (select jsonb_array_elements_text(p->'delisted'))
      and ticker not in (select ticker from jotos.reserved_names);
  end if;$q$);
    if v_new = v_def then raise exception 'worker_apply patch did not apply'; end if;
    execute v_new;
  end if;
end $$;

revoke execute on all functions in schema jotos from public, anon, authenticated;
-- All universe tickers are reserved (names are checked client-side against the universe).
insert into jotos.reserved_names (ticker, name) select t, 'ticker:' || t from unnest(array['PXVT','QUIL','SPIL','BRZW','VRMF','GLTR','GLDF','TRIN','CRUM','LUXL','PNCA','CRNE','HIVE','FZZN','CHFR','YACH','JPLX','SPRK','VRCP','BUBL','GRIN','AGLS','GRSH','LIFT','THST','GNWR','VNDR','EMRL','WHTL','IRNC','CBLT','DRLL','TPZC','CRRN','RVNS','PCCK','BBBL','PNNC','THMA','BRGH','MNTW','OTGT','GLDB','VLRB','LNSP','HGHL','PHTN','PEPR','GLDN','COPI','NBLS','CRMP','PNTR','VLRT','GLDR','RPBL','GBBL','DDLN','STNT','MIMU','RGTT','HRLD','RGLR','BLMF','FTHR','WXLY','TDVL','ARCD','HLLW','ENZY','GLDD','BRCA','MIST','GOTR','GOMO','GIMO','SFFR','VLVT','RYLS','COVO','CRSS','FRTN','BTQV','CRPU','RLVL','OKHR','HGHC','BLLN','FDDL','STRL','IVRY','PDDL','LRLB','HOYA','LVLW','DSKS','BRZG','FRBN','STLG','HIFI','MNRL','ASHG','DMND','ANCH','BUAR','ASTE','MNLT','TNGR','SNDR','STCR','GLWW','MRML','PHSE','SUMA','PNHL','WHMO','LNCH','SNNY','HNYL','RAVA','BTTL','BLZC','PECH','HIPH','PNCW','GOCL','TRQW','HOEN','THHO','SLKV','FLMN','OLDT','CSCD','GISQ','BRSY','TPZB','CRFI','PEMA','GZTT','OAAI','SUPU','TDLR','CPPR','IVGR','GORE','MNYB','FEIN','HRBR','CSTL','FLLW','FRGH','MIPU','CRRE','FIBE','FIUT','BYMR','OAIN','CRHE','BLLW','LGNF','VEIN','SMMT','JTFL','RAEN','CMNT','LRLS','MOOA','RLYL','BRBR','HICL','BJPN','TWRW','EMGL','JTFR','GOAU','EMLO','BRUT','ISLW','CNSW','MOBI','QTWS','HIMA','SNFL','CRWO','RYLB','PEBE','WHPA','QCKL','BYSD','FLLO','CRFL','PNNL','GOWE','LNKW','FITR','FIGR','CRR','WHME','GOBR','CLFF','AZRM','WLLN','PETI','TRFF','PTTG','HLFL','SUFA','DNMR','SESE','PEEL','JTST','WECR','STVI','RGLC','COMI','WHST','GOME','COMA','SLRL','DUGR','PLMT','PLTN','PXLS','STDE','SUSU','SUOA','LRKS','PEBU','BSKT','CPTL','MRBL','SAVO','FAPE','PEMI','OACR','MIMA','VLRM','GIAS','MAAL','HRVS','PTRW','OPLR','COKI','MJST','MOSU','PLSC','SAFL','CABI','SCNW','CNVY','MRKT','MIPE','BRCK','BABU','WHRE','PEDE','CRST','APXW','HISA','GOSI','MRCH','BUBR','TPZH','GNDL','SLVR','LRLG','BRDG','SSHL','MRRW','COPU','RGLP','GOSU','CRTW','OLTO','ROBR','DYNM','ARSH','ROBA','MNRC','OAPL','FIGO','IVGL','OTZ','FALA','PPLN','HAGR','RAEL','SUES','LGHT','NBLH','BUPI','JWLH','MAOA','STST','FZZW','DGU','IVOR','REBU','GILA','DDFY','MYCB','NOSW','MACA','FBRL','SULE','SOF','OTP','MAPO','CRMS','ISLN','LCKB','HICA','APXF','ASFA','GOFO','COCO','FRSH','FLRW','IVAN','RSRV','DUME','PLGL','IVSA','SWPP','ARAR','LIPI','MESH','BRZP','RBO','COLA','BLZX','TRRC','MEDE','WETH','OPLS','BTQ','LKLN','PLSK','STFA','OAGR','FLCA','CRLA','EXCH','DDPN','CLNC','COEX','RVRL','AIRI','ARCH','MOFI','DUMA','QRRY','GRND','BUCL','RLYS','ORTH','TRSR','CRSL','ECHF','CNCR','CRMB','TOCR','CMPN','PUGA','PNNT','GOLO','CLLW','VEFL','RGLH','PLFE','CNTR','HNYC','FSN','GRCE','BRGL','LGNH','MOHA','RAGE','AIST','SURE','PRMR','PUCO','QUGI','PTRM','COAN','LMNL','CRLI','ASEL','STT','FITE','KLST','RAON','REEX','NBLR','PUFI','JTSL','PLGA','GRAR','FIMI','SIPU','TOCL','HIGI','BRSP','PNNM','SMU','OPLG','BRNZ','PLTF','THRE','RMPR','OPLM','CRHI','CRSA','WHDI','JTZP','COHO','DRRC','AICA','STBR','STMA','WESE','MRCY','BOBO','PURE','PLTO','MEFR','BRFO','NTRN','SUPA','LRLW','GREX','LATH','WHHE','ANAN','BUCR','MITE','BEAE','AIGL','TPZW','PLCN','MOVO','CHTH','ASL','NRWS','BRCO','IVRE','PRSS','CLRK','FACR','SNRY','SUBR','MEWA','PLHO','MOBY','FAHO','LASU','KLPN','LKST','PIAU','GOGI','PLPU','GICH','SUFI','GRO','RGLV','MAME','MSI','RERE','RLGT','WHGR','RAHI','RGBR','COSE','HIGA','SRU','CDXS','LIWE','LDGR','REPA','STDH','RLR','MEFI','WLDC','RAPU','BRNR','VAWE','GOSE','THWE','RESA','REVE','FEHO','BMPN','HOGO','MOGU','RARE','GISU','PLSH','EMBR','BLMW','TRTR','FLRE','CMBC','BEGI','STNE','PESO','DUGO','ASDU','PLZF','BYTL','BEPH','PEMO','PEDR','BRAR','PUIN','MOLA','NRTH','ASBR','WTTP','MAHA','WEDE','MIRA','RAAS','OTC','MAPL','FAGR','MALA','MIFU','COCR','GLWF','OTIL','SASC','NRLY','PNNH','OAAS','OAFI','SUGE','MAGO','PUGI','SUIN','MOPI','THGO','SISH','TOWE','FIMU','HOMO','HIQU','AZRC','LRDR','BRZS','MAAN','SUEL','SQRG','LABE','HACA','BNTY','GRLL','TACH','PEST','GBO','SUGA','QUBR','GOUT','HIME','ASRA','ENTH','CFR','OPLB','RGLW','GLDV','QULA','ASOF','CRBN','SUAQ','QRTR','NOOR','FIHI','STBA','CRAR','WEFI','RGLK','PIHA','OACO','CTLY','LMNM','DURE','RADE','PUPL','LRLF','LABR','PXLM','QUHO','FEFO','PLSM','CRTF','CACA','BYWR','AZRN','FLCL','SUPE','HABO','FODI','SUCR','OABR','CRTH','SUGR','MAAQ','SQRH','VEVE','HLXL','NBLK','REE','HEME','HIAS','SBC','OAEN','VEMA','AQWS','GIRE','MEPA','RESC','VEFO','GOLU','MAEC','PUTR','GLMS','SPLL','RYLW','AZRV','WHLA','MTRX','MEME','HAAN','GOGR','CHRP','LICO','SCF','NORI','GICR','MASP','ISLF','PNND','STKI','LEFI','GLLR','VETO','FIAV','FAWE','MAHO','COO','MIHO','ISIS','PXLC','LRLP','MAFL','BRFI','BFR','QUAE','VLRN','BUIS','VAST','FEWA','HILI','COSY','HVNL','FEMO','OTLT','FEVA','RLCR','FRMG','PESP','FIMA','DYDY','ASPE','SUNE','CLCL','ASSR','DPTH','PUPR','RYLX','MABA','GRAT','PEME','FLMF','SQRP','OAPA','DIPA','DUHI','CRHO','ARR','BCR','BRMI','MORE','PLST','RAGO','CHTR','PEHO','WHMA','VLRS','CRFE','CREN','GOWO','MICO','FEDU','ARMW','ROSP','LRLT','MAEM','WEHO','PIPI','MOHO','MEIN','WHGO','CRCR','FLZE','DIEL','DYY','SHRH','AZRB','JTKN','BRSR','VLRV','TARE','MASK','MHC','BRDR','MAMA','AQAQ','BIU','MEHA','OAGO','PII','AZRW','SGNL','LAMA','DUSU','CODR','CAMA','SEHE','VTE','PXLW','PLBI','FIFI','PLBA','MAAR','COAE','PNNB','TKMK','RVE','BRKR','WHE','MOSY','NRLN','SUBO','DPTF','MAST','DSKC','LTHR','BRHE','COGR','CODY','BYPN','FIDU','OPTC','BUSW','PLMA','BRNE','MAFI','PRHV','ASEN','INGT','FLMC','CSTG','MARA','PIMY','QUQU','REGA','MRQX','LELE','BRWV','PEAS','PRSP','ASWA','HAHA','LPCR','LRLN','LABI','HIEM','HOFA','STCO','GOLA','BRWE','PRU','AMPG','VECL','GTFY','MAGI','GAM','OALE','QLLC','GRKE','CRTL','LIWI','MAPA','CAA','GIEX','RLYB','BCCG','FABA','OAKI','SGM','WHPE','QUCO','OAGI','GLDX','HRTH','CLL','SUAE','LNWL','MNTX','FIRE','PECO','LIGE','PDE','FAOF','TOBO','SPRN','HAA','FAME','WEME','COPA','LNRV','QSTF','WERA','CTRS','DIIS','ELMN','RGLB','QUU','BYTR','CCS','PFU','TALA','ECHS','IRIR','SUBU','PMPG','BCG','BECR','PEPE','HLHV','BESU','WEWE','PEGO','FIPL','WHPL','SPBR','GOPO','THIN','REWA','MRO','COEL','LADU','SUFL','MAJE','JTWV','RVTL','BASU','FEPE','TNCR','SUHE','GRRE','AZMA','LRLL','SUHI','DIRE','IVQU','GOCR','PPU','MAWE','BALI','FNTN','SQRM','SNTN','TPZR','QTGT','TDMR','COST','HIWE','GOHO','WEOA','PSW','CRAQ','TEPR','LIGA','GNRG','PIU','REMA','PRPU','SIBU','WHBO','SPSP','MAAG','IVPI','MNSN','THSO','HAI','PHR','HICO','WHFA','FAFE','LAPR','ZPHY','STLX','RYLM','OARE','BRRA','GOPR','LGCY','PEGR','PISI','KYST','SPH','WHPO','ASMA','LABU','COPE','SEHA','MEHO','LEE','BUOU','HALE','LAIN','BUDR','GLR','SGG','CRGR','PNTH','BAGL','MOTH','FEAS','TDWR','SUEC','TRBN','HIBR','LNBR','BOPA','OAGA','PIIS','PUMO','PETH','BRSL','REBO','JYST','DSKF','GFO','LAFL','TABU','SUWA','SAAR','NTWR','HVNM','SUTR','RAHO','BRBE','PCL','PUKI','BRGR','GOFI','MAEN','RSDN','PEIN','CLHO','BEME','KLCR','RLXP','CRPE','PNNR','FSNP','MMA','LUEN','QURE','KRNL','SETO','ASSA','LALE','HOCR','PRTM','RESP','GIEN','ASPL','HEUT','VEIS','LCKC','RAHE','BUFL','SESP','HOFI','AMS','OAPE','PLZE','CCO','GITH','QRU','NXS','NBLP','BECA','OPLH','COME','WEGR','SCB','CORE','CRTG','VESP','SILA','QUDE','MYC','BDFL','COFI','ASFE','CONC','FLDF','STIS','PLAG','MEEN','GOHA','PLSE','CRHA','FOFO','MRL','GANE','PEHI','PGE','PMPS','FNDR','BBU','RRA','PUOA','CHR','PIE','OPLF','FEDI','JTWS','MATO','BRRL','SBM','EMEM','HHH','BRSO','TPZK','STF','BEHO','STPR','ARBU','HNYG','PTRS','CMO','VACO','GOMA','CLR','WELL','PLFL','GIGI','RNGV','GITR','LALA','MOFA','GOOA','FEPO','HGPT','PECY','FAPH','BLLC','MOSP','TALI','THBU','VEGR','NEPO','MOMA','MAFO','REPR','PLPR','THBI','WECA','RAGI','GILI','CRCO','MLM','ARRC','SMLT','LMNX','ISHO','MAKE','GOCU','CAPI','PLCX','GICO','LCS','CASC','PLNE','CACH','BAVO','LAIS','MGI','RMDY','SUAS','AZRR','CMBF','FLOF','CRBO','CRAT','FEPL','GRDW','CLRE','CHP','COCL','GOLD','PSTN','HOWI','MOCL','HISP','NBLB','RSNP','WHWA','BUAT','CAAE','COLU','MNTS','STLA','QUTH','BTLR','MOBU','BECO','FOO','DYNA','GPO','CRM','LADE','PML','OPLL','GSN','SEST','STHO','MACR','GOQU','EMM','THME','ORBT','CRIN','PEEX','CRCA','HEHE','RVTS','CHB','HATO','MOGO','GRDF','ATRM','RPE','HOME','RABR','BRVI','CHCH','PLGI','PABR','CER','CATA','HOEL','VEVI','SNT','HLXT','PUGO','VLHV','THCO','GGO','BUBO','VEBA','RYLC','COCA','BAR','AIAE','GOKI','CFFR','PNNK','IVAR','HIMI','CICI','ZEEN','WHMI','LNFL','LIVI','OAEL','HIPA','FOIN','MRNR','PESU','CALE','GIBR','MLO','JTCR','OGA','CLIF','MRA','PRTR','LIKE','FIHO','ECHC','ALTT','LIPU','PERE','INBR','GLWH','ISRE','ORHA','OROR','SUST','RGL','QUPU','SUBE','MAFA','FSNG','VLRC','VEAQ','ISLP','FIE','MEGE','FOAS','GBI','INKG','EXPR','VABR','ZEZE','THPE','QUVA','EXRE','EMEL','GOST','FEWE','PLBO','STRY','PENH','FII','GIWI','MAA','MADY','HAPR','CNSL','SNCW','TRDH','MBA','LIIN','HYDR','GOC','CCA','PICO','MATH','NOMA','COIN','GIHE','WLLT','RPR','TAMA','LMA','FGI','PIPE','SBT','GRDB','MEPR','AGSF','ELXR','LFE','AZRG','MOGA','MEGR','LAFI','HAFL','OAME','BACU','DIMA','LPFY','CLLG','MAPE','VELU','BROA','CRLO','COVA','PEGU','ASH','SUGO','BYWL','LGC','CCH','APXL','CHRM','SIEC','GIRA','VGM','PLVA','FLSE','WMH','ATPR','OADE','MIFI','SUTH','MARK','LSA','ZPPL','GLD','CRDC','CCR','SEFO','CRO','RELO','HMO','APXC','LILA','PXLN','WEDU','PME','SIFU','LAMI','THWH','LAAT','GOBE','FEOA','ASAS','GAST','CMBG','LTHS','SULA','HAVA','FOUN','GOEN','BRLI','MIFA','CSI','MABE','RBC','BZZX','FMI','SPL','BROI','TACO','SUUT','MASH','MOBE','PRTW','DCTG','BUCH','JOJO','VAGO','SPBO','MOGR','BRPR','CRMO','COAS','ASSY','DIME','PLAS','TDWS','SAST','PEFI','LAA','VLVW','OTGM','FIBR','SLU','BACO','TNCL','PYLN','BTQM','ECHP','MRTR','DUNM','REAU','ELIN','OPLK','PGU','MAPR','CRBE','ASS','COKE','PBE','DIGR','IVFA','LNBS','RSNH','QUPE','FLVI','FACO','LAPE','CMB','BEST','LVLF','ADTR','PLCA','BRTH','COCH','MOVA','LAGA','RLYW','MYCV','PNNS','WEMA','BEIN','SKYW','PULA','PNNF','VACR','EMFL','MIWH','PLDE','NOOP','QTXX','FAGO','STOR','ZEE','SAFI','TOTO','FND','SPP','RAPR','MATR','LFA','LEDG','NRO','ENCR','GOAE','DUFO','WEEN','TPZG','CUPO','MML','PCE','MLA','BUQU','QUKI','GIDI','LNCR','GRCR','LICR','GLDW','PLTH','AICH','VLTW','GIBI','GRFO','VLLY','SUFE','HOAS','FLDM','MOBA','OAMA','MAUT','CRPR','BYBY','HICU','BUMI','GODR','LALI','CRRL','NCTR','VAMI','VIE','LIFL','ISLS','GIDE','TIH','GTO','LRLZ','CRRP','FRGX','FAFI','PLEN','EMIO','SUAM','TWRL','LGCH','COBI','TCKR','SPU','RAMO','GIGR','BRQU','GOMI','DURA','PTL','CRCL','SYNC','HAPA','MFO','CPO','ENEN','JEJE','BAFI','GOFU','CRRA','AMPL','SQPR','SHLD','SIME','RBAM','CRAZ','MRQW','TUIN','BUBU','WIWI','FEAG','TDRW','CHLI','PEE','WLL','STSA','LGNW','DUSO','SAKE','MIFO','PEBR','BGR','FAUT','SUAR','OAQU','KNDR','PETE','CRSM','QSTC','CKO','PUFE','BFU','FICR','RESE','PPT','DICH','SST','DUVA','CPWL','RAA','ADTS','LTH','FIPO','SLTL','HEE','ARCA','BCNG','WECL','CPT','MRNB','RATH','SCA','BELA','PEGI','CRTN','PEAQ','AITO','MOME','NOPU','FLRF','ARMX','ECHN','HCF','GRGL','PMPW','PLAL','GIWH','EPX','SACO','SNLN','SWPF','PLOP','SALI','RALA','LARK','PLPL','DIBR','LRLK','PEFE','TPZL','CAIN','CLRN','PEBI','AZAR','CRNK','BDU','DREN','STAR','CRMI','GIPL','SNS','TAEN','ASQU','OPSP','LNKR','OALA','FLMA','SPEN','ALLY','VAUT','WHAS','GOPI','OTH','PYXT','CPLN','SNPG','SSU','BBR','HOPO','MACE','COWE','DIEX','QLLW','NOVI','CFO','SAGR','OPLI','LNCL','ASFO','VLVG','SBU','KNDL','TWRF','LTTC','GCI','MNST','GLTL','SEPA','BAE','NENE','COAT','AZRS','SILU','FHA','GOAS','SLVB','CRPL','PLU','GOSN','RLRT','RADR','PIHE','VNFL','BUUT','LAGO','PSH','CRPN','HOVA','FLOP','JOO','EMMO','PLSI','DIGU','PLOR','LMNB','SUPL','PRSM','MECL','WHSU','OTAS','BRLA','PLAU','FRFR','FLRL','STER','BEAS','THSU','WCE','WEBE','TPRP','MAVI','OTPN','VEHY','STFR','LAWE','CRWH','BRKW','PEPL','FEHA','SUVI','QTXB','FSTH','CLS','SSG','PEAC','GSHR','HIST','NBLF','IHS','SYPA','GOGE','GRBO','MFA','MSA','JTWR','COOA','PBP','SLTV','MOHE','MOWH','SHDE','BRME','GLOL','BSTR','CMP','AZRZ','STSP','GIHI','QUAR','PLWA','MALI','OPAE','NRMR','MRDN','DPTM','MOPA','MACO','PFB','QUEN','EMCA','VECU','AMZ','LIVO','FLHE','LAUR','BRPA','JOEN','JEAE','MIAS','BUSU','JTVN','PTE','MARB','GSO','SNCC','FLBU','GGR','NOBU','SCT','GICA','OPLN','PNH','MOBR','ISLB','BQR','HARB','FORT','CGG','BAEC','SUJE','AZRT','LWI','RAME','SAHE','CSTH','QCU','PIRE','BEBE','MOAU','RESN','BEBU','FBI','MIQU','COPP','BASP','CSTP','GTVL','MEHI','MOBO','STGR','LNPR','IVLE','REHO','GLPN','STTI','BUWA','TWRX','CPHR','REHE','HIPE','SPNN','PETT','STZE','SEOR','RAVE','PEPA','BRKS','GLHI','WFRL','CADE','QUME','CST','LAHO','PIBE','FLDL','CPR','PLDU','DUAQ','STCL','PEGL','LICA','PUCR','QUPL','SPE','EMCO','PNLG','TDLV','LDWR','SPUT','ASMI','VECO','REKI','PYGT','GOFA','SCNH','FLGI','HACO','PMPL','RBA','FLMW','PRE','PEFA','PICL','MTI','RBE','COLE','DUAI','CAOR','PEOI','GOND','PEBL','SUQU','SYSY','SUSA','LAWA','OPRE','SNPS','LASE','LAPU','VAEN','DRI','SUDY','IVGA','HVI','PLSL','LAAN','MIMO','PNRH','CRIM','DFU','JOSO','BRMA','GEO','EXEX','NOGA','FLA','LDG','GMI','HOPL','SUHA','BSA','PEZE','CTL','GOAQ','LGPT','DUBR','SCPW','COSW','TDLN','PIST','PLGR','CABO','DRDR','MOQU','ASGA','LGNC','FIDD','PEWE','CMA','MOMI','NORE','RVTV','HNYR','BRZX','PLIN','SULU','CRVA','HISO','LMNV','MIPA','VAFI','GLTT','LTHX','LWA','PEAT','AUAU','HIEN','MOTO','CHPL','MCE','PLPA','TDWL','PCC','OAKH','MONA','CMR','COSL','OTSA','SEAR','GRSI','SESC','ROME','GHO','FEBR','OTCW','FRMV','BEWE','DUCR','AMPX','BMR','PENE','SUBI','OPLE','MARE','NOQU','SKAI','OTLN','DEDE','LRK','PEPU','TAEX','LCKF','SCSC','HILE','PSL','RADI','PNNP','DUMI','SABA','BRR','MEWH','PPE','CONS','MEE','FLWL','VADU','PRS','STFF','BRWR','PEBO','INGO','HEAR','GITE','QUFI','HOBI','GWO','BIKI','HAST','DEAS','GSR','MOHI','QUAG','FAGA','BLH','BEDE','RGLL','VASU','GIDR','SPTL','FIOA','PNRM','GLEI','OPGR','HUE','GRHA','PNVQ','CRVL','COFF','GRR','MBO','STRA','FZZH','WII','SCU','HAAQ','MPA','RLYX','CRMR','SUBA','GRGR','PLLA','LAGI','PTLW','PNDJ','BUU','PLTS','SUAT','LGCS','CRES','LDVT','MRM','LKHV','CWO','FLFI']) t on conflict do nothing;
