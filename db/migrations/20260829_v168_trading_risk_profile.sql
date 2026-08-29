-- V168: bounded trading risk profile as a second control-plane axis.
--
-- Bot mode answers HOW VETO may act (signal/paper/agent/live).
-- Risk profile answers HOW MUCH bounded risk the same fail-closed gates may allow.
-- AGGRESSIVE never grants live authority and cannot disable Safety, Admission,
-- Portfolio, Stress, Reconciliation or Kill Switch gates.

begin;

alter table veto.bot_control_state
  add column if not exists risk_profile text not null default 'STANDARD'
    check (risk_profile in ('STANDARD','AGGRESSIVE'));

alter table public.veto_bot_control_status
  add column if not exists risk_profile text not null default 'STANDARD'
    check (risk_profile in ('STANDARD','AGGRESSIVE'));

alter table veto.bot_cycle_events
  add column if not exists risk_profile text not null default 'STANDARD'
    check (risk_profile in ('STANDARD','AGGRESSIVE'));

-- Each PAPER intent records the exact bounded risk profile used by the final
-- execution gate. Existing rows predate AGGRESSIVE and therefore remain STANDARD.
alter table veto.paper_execution_intents
  add column if not exists risk_profile text not null default 'STANDARD'
    check (risk_profile in ('STANDARD','AGGRESSIVE'));

-- Closed-loop diagnostics must never mix samples produced under different sizing
-- and execution thresholds.
alter table veto.autonomy_execution_traces
  add column if not exists risk_profile text not null default 'STANDARD'
    check (risk_profile in ('STANDARD','AGGRESSIVE'));

alter table veto.autonomy_paper_performance
  add column if not exists risk_profile text not null default 'STANDARD'
    check (risk_profile in ('STANDARD','AGGRESSIVE'));

create index if not exists autonomy_execution_traces_profile_strategy_idx
  on veto.autonomy_execution_traces(
    risk_profile,mode,strategy_id,market_regime,observation_horizon_seconds,updated_at desc
  );

-- control_version is immutable audit identity and now contains :STANDARD: or
-- :AGGRESSIVE:. Derive the persisted intent label from that identity so a later
-- control-state change cannot relabel an already evaluated intent.
create or replace function veto.derive_paper_intent_risk_profile()
returns trigger
language plpgsql
security definer
set search_path=veto,public
as $$
begin
  if position(':AGGRESSIVE:' in coalesce(new.control_version,'')) > 0 then
    new.risk_profile := 'AGGRESSIVE';
  else
    new.risk_profile := 'STANDARD';
  end if;
  return new;
end $$;

revoke all on function veto.derive_paper_intent_risk_profile() from public,anon,authenticated;

drop trigger if exists derive_paper_intent_risk_profile_trg on veto.paper_execution_intents;
create trigger derive_paper_intent_risk_profile_trg
before insert or update of control_version on veto.paper_execution_intents
for each row execute function veto.derive_paper_intent_risk_profile();

update veto.paper_execution_intents
set risk_profile=case
  when position(':AGGRESSIVE:' in coalesce(control_version,'')) > 0 then 'AGGRESSIVE'
  else 'STANDARD'
end;

-- Rebuild the non-sensitive read-model sync so the browser can display the
-- actual server profile. No mutation privilege is granted to anon/authenticated.
create or replace function veto.sync_bot_control_status()
returns trigger
language plpgsql
security definer
set search_path=public,veto
as $$
begin
  insert into public.veto_bot_control_status(
    singleton,mode,risk_profile,kill_switch,live_execution_enabled,live_transport_available,
    trading_adapter_count,live_arm_expires_at,effective_state,reasons,control_version,updated_at
  ) values (
    true,new.mode,new.risk_profile,new.kill_switch,new.live_execution_enabled,new.live_transport_available,
    new.trading_adapter_count,new.live_arm_expires_at,new.effective_state,new.reasons,new.control_version,new.updated_at
  )
  on conflict(singleton) do update set
    mode=excluded.mode,
    risk_profile=excluded.risk_profile,
    kill_switch=excluded.kill_switch,
    live_execution_enabled=excluded.live_execution_enabled,
    live_transport_available=excluded.live_transport_available,
    trading_adapter_count=excluded.trading_adapter_count,
    live_arm_expires_at=excluded.live_arm_expires_at,
    effective_state=excluded.effective_state,
    reasons=excluded.reasons,
    control_version=excluded.control_version,
    updated_at=excluded.updated_at;
  return new;
end $$;

revoke all on function veto.sync_bot_control_status() from public,anon,authenticated;

-- V167 keeps a profile-agnostic v1 research summary for historical continuity.
-- V168 writes a v2 summary with risk_profile in the segment identity. Consumers
-- should prefer v2 whenever the profile feature is deployed.
create or replace function veto.capture_autonomy_profile_performance()
returns trigger
language plpgsql
security definer
set search_path=veto,public,extensions
as $function$
declare
  v_trace veto.autonomy_execution_traces%rowtype;
  v_intent veto.paper_execution_intents%rowtype;
  v_segment_key text;
begin
  if new.state <> 'OUTCOME_OBSERVED' or new.intent_id is null then
    return new;
  end if;

  select * into v_intent
    from veto.paper_execution_intents
   where intent_id=new.intent_id
     and mode='PAPER' and gate_decision='ACCEPT';
  if not found then return new; end if;

  -- The V167 trigger is alphabetically earlier and normally creates the trace
  -- first. If it did not (malformed/incomplete evidence), fail closed and let the
  -- repair/backfill path revisit the sample rather than fabricating a trace.
  select * into v_trace
    from veto.autonomy_execution_traces
   where paper_intent_id=v_intent.intent_id
     and methodology_version='autonomy-closed-loop-v1'
   order by updated_at desc limit 1;
  if not found then return new; end if;

  update veto.autonomy_execution_traces
     set risk_profile=v_intent.risk_profile,updated_at=now()
   where trace_id=v_trace.trace_id;

  if v_trace.strategy_id is null or v_trace.observation_horizon_seconds is null then
    return new;
  end if;

  v_segment_key := encode(digest(
    v_trace.mode || '|' || v_intent.risk_profile || '|' || v_trace.strategy_id || '|' ||
    coalesce(v_trace.strategy_family,'') || '|' || v_trace.market_regime || '|' ||
    v_trace.observation_horizon_seconds::text || '|autonomy-paper-performance-v2-risk-profile',
    'sha256'), 'hex');

  insert into veto.autonomy_paper_performance(
    segment_key,mode,risk_profile,strategy_id,strategy_family,market_regime,
    observation_horizon_seconds,n,mean_expected_edge_bps,mean_predicted_cost_bps,
    mean_modeled_cost_bps,mean_signed_post_fill_return_bps,mean_paper_net_edge_bps,
    positive_net_edge_rate,sample_status,computed_at,evidence_class,
    grants_execution_authority,methodology_version)
  select
    v_segment_key,v_trace.mode,v_intent.risk_profile,v_trace.strategy_id,
    v_trace.strategy_family,v_trace.market_regime,v_trace.observation_horizon_seconds,
    count(*)::integer,avg(expected_edge_bps),avg(predicted_execution_cost_bps),
    avg(modeled_execution_cost_bps),avg(signed_post_fill_return_bps),avg(paper_net_edge_bps),
    avg(case when paper_net_edge_bps > 0 then 1.0 else 0.0 end),
    case when count(*) >= 40 then 'OBSERVED_PAPER_SAMPLE' else 'INSUFFICIENT_HISTORY' end,
    now(),'PAPER_EXECUTION_EVIDENCE',false,'autonomy-paper-performance-v2-risk-profile'
  from veto.autonomy_execution_traces t
  where t.mode=v_trace.mode
    and t.risk_profile=v_intent.risk_profile
    and t.strategy_id=v_trace.strategy_id
    and t.strategy_family is not distinct from v_trace.strategy_family
    and t.market_regime=v_trace.market_regime
    and t.observation_horizon_seconds=v_trace.observation_horizon_seconds
    and t.evidence_class='PAPER_EXECUTION_EVIDENCE'
    and t.sample_authority='RESEARCH_ONLY'
  on conflict(segment_key) do update set
    risk_profile=excluded.risk_profile,
    strategy_family=excluded.strategy_family,n=excluded.n,
    mean_expected_edge_bps=excluded.mean_expected_edge_bps,
    mean_predicted_cost_bps=excluded.mean_predicted_cost_bps,
    mean_modeled_cost_bps=excluded.mean_modeled_cost_bps,
    mean_signed_post_fill_return_bps=excluded.mean_signed_post_fill_return_bps,
    mean_paper_net_edge_bps=excluded.mean_paper_net_edge_bps,
    positive_net_edge_rate=excluded.positive_net_edge_rate,
    sample_status=excluded.sample_status,computed_at=excluded.computed_at,
    evidence_class='PAPER_EXECUTION_EVIDENCE',grants_execution_authority=false,
    methodology_version='autonomy-paper-performance-v2-risk-profile';

  return new;
exception when others then
  -- Research diagnostics never block upstream lifecycle persistence or execution.
  return new;
end
$function$;

revoke all on function veto.capture_autonomy_profile_performance() from public,anon,authenticated;

drop trigger if exists capture_autonomy_profile_evidence_trg on veto.paper_execution_lifecycle_events;
create trigger capture_autonomy_profile_evidence_trg
after insert or update of detail,state on veto.paper_execution_lifecycle_events
for each row
when (new.state='OUTCOME_OBSERVED')
execute function veto.capture_autonomy_profile_performance();

-- Force the existing singleton through the read-model function after the schema
-- change without changing mode, kill switch or live authority.
update veto.bot_control_state
set updated_at=updated_at
where singleton=true;

comment on column veto.bot_control_state.risk_profile is
  'Server-authoritative bounded risk appetite: STANDARD or AGGRESSIVE. Never an execution-authority grant.';
comment on column public.veto_bot_control_status.risk_profile is
  'Read-only public projection of the active server risk profile.';
comment on column veto.paper_execution_intents.risk_profile is
  'Exact bounded risk profile encoded in the immutable execution control identity.';
comment on column veto.autonomy_execution_traces.risk_profile is
  'Risk profile used by this autonomous PAPER execution sample.';
comment on column veto.autonomy_paper_performance.risk_profile is
  'Risk-profile dimension for v2 PAPER performance summaries; Standard and Aggressive are never pooled.';
comment on function veto.capture_autonomy_profile_performance() is
  'Profile-aware research-only PAPER summary. Never grants execution or promotion authority.';

commit;
