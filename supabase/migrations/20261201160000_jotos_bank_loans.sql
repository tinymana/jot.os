-- JotOS: Bank of Jottonia loans (borrow ≤ 50% of net worth, daily interest, margin calls). Mirrors config.ts loan* settings.
alter table jotos.accounts add column if not exists debt bigint not null default 0 check (debt >= 0);

create or replace function jotos.net_worth(p_account uuid) returns bigint language sql stable set search_path = '' as $$
  select a.cash
       + coalesce((select sum(p.qty * q.mid) from jotos.positions p join jotos.quotes q on q.ticker = p.ticker where p.account_id = a.id), 0)
       + coalesce((select sum(jotos.bps(i.price_paid, c.resale_bps)) from jotos.inventory i join jotos.catalog c on c.id = i.item_id where i.account_id = a.id), 0)
       - a.debt
  from jotos.accounts a where a.id = p_account
$$;

create or replace function public.jotos_borrow(p_amount bigint) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_acc jotos.accounts%rowtype; w jotos.world%rowtype; v_max bigint;
begin
  if v_uid is null or not exists (select 1 from jotos.profiles where id = v_uid) then return jsonb_build_object('ok', false, 'error', 'no_citizen'); end if;
  if p_amount is null or p_amount < 100 then return jsonb_build_object('ok', false, 'error', 'invalid_amount'); end if;
  select * into w from jotos.world where id = 1;
  select * into v_acc from jotos.accounts where id = jotos.ensure_account(v_uid) for update;
  v_max := greatest(0, floor(jotos.net_worth(v_acc.id) * coalesce((w.config->>'loanMaxLtv')::numeric, 0.5)) - v_acc.debt);
  if p_amount > v_max then return jsonb_build_object('ok', false, 'error', 'over_limit', 'max', v_max); end if;
  perform jotos.post(v_acc.season_id, v_acc.id, 'loan', 'Bank of Jottonia loan', null, w.tick,
    jsonb_build_array(jsonb_build_object('account', 'sys:bank', 'amount', -p_amount), jsonb_build_object('account', 'cash:' || v_acc.id, 'amount', p_amount)));
  update jotos.accounts set debt = debt + p_amount where id = v_acc.id;
  return jsonb_build_object('ok', true);
end $$;

create or replace function jotos.repay_loan(p_account uuid, p_amount bigint, p_memo text) returns bigint language plpgsql set search_path = '' as $$
declare a jotos.accounts%rowtype; v_amt bigint;
begin
  select * into a from jotos.accounts where id = p_account for update;
  v_amt := least(coalesce(p_amount, 0), a.debt, a.cash);
  if v_amt <= 0 then return 0; end if;
  perform jotos.post(a.season_id, a.id, 'loan', p_memo, null, (select tick from jotos.world where id = 1),
    jsonb_build_array(jsonb_build_object('account', 'cash:' || a.id, 'amount', -v_amt), jsonb_build_object('account', 'sys:bank', 'amount', v_amt)));
  update jotos.accounts set debt = debt - v_amt where id = a.id;
  return v_amt;
end $$;

create or replace function public.jotos_repay(p_amount bigint) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_acc uuid; v_paid bigint;
begin
  if v_uid is null or not exists (select 1 from jotos.profiles where id = v_uid) then return jsonb_build_object('ok', false, 'error', 'no_citizen'); end if;
  v_acc := jotos.ensure_account(v_uid);
  v_paid := jotos.repay_loan(v_acc, p_amount, 'Loan repayment');
  if v_paid <= 0 then return jsonb_build_object('ok', false, 'error', 'invalid_amount'); end if;
  return jsonb_build_object('ok', true, 'paid', v_paid);
end $$;

create or replace function jotos.loan_upkeep(p_season text) returns void language plpgsql set search_path = '' as $$
declare w jotos.world%rowtype; v_day bigint; r record; v_bps int; v_cov numeric; v_assets bigint; pos record; res jsonb; v_sold text[]; v_paid bigint;
begin
  select * into w from jotos.world where id = 1;
  v_bps := coalesce((w.config->>'loanInterestBpsPerDay')::int, 20);
  v_cov := coalesce((w.config->>'loanMarginCoverage')::numeric, 1.25);
  v_day := w.tick / (w.config->>'ticksPerDay')::int;
  insert into jotos.jobs (job_key) values ('interest:' || p_season || ':' || v_day) on conflict do nothing;
  if found then
    for r in select a.id, a.profile_id, a.debt, coalesce((p.settings->>'notifyDividends')::boolean, true) wants
             from jotos.accounts a join jotos.profiles p on p.id = a.profile_id where a.season_id = p_season and a.debt > 0 loop
      update jotos.accounts set debt = debt + ceil(r.debt * v_bps / 10000.0)::bigint where id = r.id;
      if r.wants then perform jotos.notify(r.profile_id, 'alert', 'Loan interest',
        format('Ꞩ%s added to your loan.', to_char(ceil(r.debt * v_bps / 10000.0) / 100.0, 'FM999,999,990.00')), '/app/bank'); end if;
    end loop;
  end if;
  for r in select a.id, a.profile_id, a.debt from jotos.accounts a where a.season_id = p_season and a.debt > 0 loop
    v_assets := jotos.net_worth(r.id) + r.debt;
    continue when v_assets >= v_cov * r.debt;
    v_sold := '{}';
    for pos in select p.ticker, p.qty from jotos.positions p join jotos.quotes q on q.ticker = p.ticker where p.account_id = r.id order by p.qty * q.mid desc loop
      res := jotos.execute_order(r.profile_id, pos.ticker, 'sell', pos.qty, 'mc:' || pos.ticker || ':' || w.tick, w.tick, null);
      if (res->>'ok')::boolean then v_sold := v_sold || pos.ticker; end if;
      exit when (select cash from jotos.accounts where id = r.id) >= (select debt from jotos.accounts where id = r.id);
    end loop;
    v_paid := jotos.repay_loan(r.id, r.debt, 'Margin call repayment');
    perform jotos.notify(r.profile_id, 'alert', 'Margin call',
      format('Your assets fell below %s%% of your loan. The bank sold %s and repaid Ꞩ%s.', round(v_cov * 100), coalesce(nullif(array_to_string(v_sold, ', '), ''), 'nothing'),
             to_char(v_paid / 100.0, 'FM999,999,990.00')), '/app/bank');
  end loop;
end $$;

do $$
declare v_def text; v_new text;
begin
  select pg_get_functiondef('jotos.after_tick(text)'::regprocedure) into v_def;
  if position('loan_upkeep' in v_def) = 0 then
    v_new := replace(v_def, '  perform jotos.pay_rent(p_season);', '  perform jotos.pay_rent(p_season);' || chr(10) || '  perform jotos.loan_upkeep(p_season);');
    if v_new = v_def then raise exception 'after_tick patch did not apply'; end if;
    execute v_new;
  end if;
  select pg_get_functiondef('public.jotos_me()'::regprocedure) into v_def;
  if position('''debt''' in v_def) = 0 then
    v_new := replace(v_def, $q$'bestReturn', a.best_return,$q$, $q$'bestReturn', a.best_return, 'debt', a.debt,$q$);
    if v_new = v_def then raise exception 'jotos_me patch did not apply'; end if;
    execute v_new;
  end if;
end $$;

update jotos.world set config = config || jsonb_build_object('loanMaxLtv', 0.5, 'loanInterestBpsPerDay', 20, 'loanMarginCoverage', 1.25) where id = 1;

revoke all on function public.jotos_borrow(bigint), public.jotos_repay(bigint) from public;
grant execute on function public.jotos_borrow(bigint), public.jotos_repay(bigint) to authenticated;
revoke execute on all functions in schema jotos from public, anon, authenticated;
