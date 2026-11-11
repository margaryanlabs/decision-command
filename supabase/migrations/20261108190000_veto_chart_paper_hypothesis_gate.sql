-- Forward VETO Paper hypothesis VP-01. Server-side execution remains modeled spot paper only.
-- VETO_GUARDED is a paper adapter derived from VETO research boundaries;
-- not a claim that primary Python VETO execution engine has authorized trades.
alter table public.veto_chart_paper_agents
 drop constraint if exists veto_chart_paper_agents_strategy_check;
alter table public.veto_chart_paper_agents
 add constraint veto_chart_paper_agents_strategy_check
 check(strategy in ('VETO_GUARDED','MOMENTUM','MEAN_REVERSION','BREAKOUT','BASELINE_DCA'));

create or replace function public.veto_chart_paper_control(
 p_action text, p_run_id uuid default null,
 p_symbol text default 'BTC', p_strategy text default 'MOMENTUM',
 p_risk text default 'balanced', p_initial_usd numeric default 1000
) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid := (select auth.uid());
 a text:=upper(trim(p_action));
 s text:=upper(trim(p_symbol));
 st text:=upper(trim(p_strategy));
 risk text:=lower(trim(p_risk));
 r public.veto_chart_paper_agents%rowtype;
 n integer;
begin
 if u is null then raise exception 'SIGN_IN_REQUIRED'; end if;
 if a not in ('START','PAUSE','RESUME') then raise exception 'INVALID_ACTION'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(u::text));
 if a='START' then
  if s not in ('BTC','ETH','SOL') or st not in ('VETO_GUARDED','MOMENTUM','MEAN_REVERSION','BREAKOUT')
    or risk not in ('conservative','balanced','aggressive')
    then raise exception 'INVALID_CONFIGURATION'; end if;
  if p_initial_usd is null or p_initial_usd<1 or p_initial_usd>1000000000000
    then raise exception 'INVALID_VIRTUAL_CAPITAL'; end if;
  select count(*) into n from public.veto_chart_paper_agents
   where owner_user_id=u and status='RUNNING';
  if n>=3 then raise exception 'MAX_THREE_ACTIVE_AGENTS'; end if;
  select count(*) into n from public.veto_chart_paper_agents where owner_user_id=u;
  if n>=30 then raise exception 'MAX_THIRTY_TOTAL_AGENTS'; end if;
  insert into public.veto_chart_paper_agents
   (owner_user_id,public_observer,symbol,strategy,risk_mode,status,initial_usd,cash_usd,high_water_usd)
   values (u,false,s,st,risk,'RUNNING',p_initial_usd,p_initial_usd,p_initial_usd)
   returning * into r;
 else
  if p_run_id is null then raise exception 'RUN_ID_REQUIRED'; end if;
  select * into r from public.veto_chart_paper_agents
   where id=p_run_id and owner_user_id=u and not public_observer for update;
  if not found then raise exception 'AGENT_NOT_FOUND'; end if;
  if r.status='RISK_HALTED' then raise exception 'RISK_HALT_REQUIRES_REVIEW'; end if;
  if a='RESUME' and r.status<>'RUNNING' then
    select count(*) into n from public.veto_chart_paper_agents
     where owner_user_id=u and status='RUNNING';
    if n>=3 then raise exception 'MAX_THREE_ACTIVE_AGENTS'; end if;
  end if;
  update public.veto_chart_paper_agents set
   status=case when a='PAUSE' then 'PAUSED' else 'RUNNING' end,
   updated_at=clock_timestamp()
   where id=r.id returning * into r;
 end if;
 return jsonb_build_object('id',r.id,'status',r.status,'symbol',r.symbol,
  'strategy',r.strategy,'risk_mode',r.risk_mode,'mode','FORWARD_PAPER');
end $$;
revoke all on function public.veto_chart_paper_control(text,uuid,text,text,text,numeric) from public,anon,authenticated;
grant execute on function public.veto_chart_paper_control(text,uuid,text,text,text,numeric) to authenticated;

