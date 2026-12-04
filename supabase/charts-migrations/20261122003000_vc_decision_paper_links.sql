-- Charts only. Requires the reviewed V176 owner-ledger schema and Charts Paper RPC.
create table public.vc_decision_paper_links (
  owner_user_id uuid not null,
  anchor_id text not null,
  paper_run_id uuid not null unique references public.veto_chart_paper_agents(id),
  linked_at timestamptz not null default clock_timestamp(),
  primary key (owner_user_id, anchor_id),
  foreign key (owner_user_id, anchor_id)
    references public.veto_chart_memory_decisions_v176(owner_user_id, anchor_id)
);
alter table public.vc_decision_paper_links enable row level security;
revoke all on public.vc_decision_paper_links from public, anon, authenticated, service_role;

create function public.vc_chart_decision_paper_outcome(p_anchor text)
returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object(
    'anchor_id', l.anchor_id, 'run_id', a.id, 'linked_at', l.linked_at,
    'symbol', a.symbol, 'strategy', a.strategy, 'status', a.status,
    'observed_at', a.last_observed_at, 'mode', 'FORWARD_PAPER',
    'fills', (select count(*) from public.veto_chart_paper_fills f where f.run_id=a.id),
    'closed_fills', (select count(*) from public.veto_chart_paper_fills f where f.run_id=a.id and f.action='CLOSE'),
    'realized_usd', a.realized_usd, 'fees_usd', a.fees_usd
  )
  from public.vc_decision_paper_links l
  join public.veto_chart_paper_agents a on a.id=l.paper_run_id
    and a.owner_user_id=l.owner_user_id and a.public_observer=false
  where l.owner_user_id=(select auth.uid()) and l.anchor_id=p_anchor
$$;
revoke all on function public.vc_chart_decision_paper_outcome(text) from public, anon, authenticated;
grant execute on function public.vc_chart_decision_paper_outcome(text) to authenticated;

create function public.vc_chart_start_decision_paper(p_anchor text, p_strategy text, p_risk text, p_initial_usd numeric)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  u uuid := (select auth.uid());
  d public.veto_chart_memory_decisions_v176%rowtype;
  existing jsonb;
  started jsonb;
  market_symbol text;
begin
  if u is null then raise exception 'SIGN_IN_REQUIRED'; end if;
  if p_anchor is null or p_anchor !~ '^v175-[a-f0-9]{64}$' then raise exception 'DECISION_UNAVAILABLE'; end if;
  -- Same owner lock as START, before checking the link. A retry cannot open another run.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(u::text));
  existing := public.vc_chart_decision_paper_outcome(p_anchor);
  if existing is not null then return existing; end if;
  select * into d from public.veto_chart_memory_decisions_v176
    where owner_user_id=u and anchor_id=p_anchor and expires_at_ms>extract(epoch from statement_timestamp())*1000;
  if not found then raise exception 'DECISION_UNAVAILABLE'; end if;
  if not coalesce((p_strategy='MOMENTUM' and d.adaptive_trend_status='RESEARCH_CANDIDATE')
      or (p_strategy='BREAKOUT' and d.confirmed_breakout_status='RESEARCH_CANDIDATE'), false) then
    raise exception 'DECISION_INELIGIBLE';
  end if;
  market_symbol := case d.instrument_id when 'HYPERLIQUID:PERP:BTC' then 'BTC' when 'HYPERLIQUID:PERP:ETH' then 'ETH' end;
  if market_symbol is null then raise exception 'DECISION_UNAVAILABLE'; end if;
  started := public.veto_chart_paper_control('START',null,market_symbol,p_strategy,p_risk,p_initial_usd);
  if started->>'mode' is distinct from 'FORWARD_PAPER'
    or started->>'symbol' is distinct from market_symbol or started->>'strategy' is distinct from p_strategy
    or not exists (select 1 from public.veto_chart_paper_agents a
      where a.id=(started->>'id')::uuid and a.owner_user_id=u and a.public_observer=false
        and a.symbol=market_symbol and a.strategy=p_strategy) then
    raise exception 'PAPER_LINK_NOT_CONFIRMED';
  end if;
  insert into public.vc_decision_paper_links(owner_user_id,anchor_id,paper_run_id)
    values (u,p_anchor,(started->>'id')::uuid);
  return public.vc_chart_decision_paper_outcome(p_anchor);
end
$$;
revoke all on function public.vc_chart_start_decision_paper(text,text,text,numeric) from public, anon, authenticated;
grant execute on function public.vc_chart_start_decision_paper(text,text,text,numeric) to authenticated;
