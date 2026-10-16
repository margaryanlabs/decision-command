-- VETO / governed PAPER: explicit, no-trade handoff between immutable
-- virtual-capital epochs. This NEVER enables or places simulated/live trades.
-- Operator-only in private schema; browser and runtime accounts get no EXECUTE.
create table if not exists veto.paper_autonomy_epoch_handoff_audit (
  audit_id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references auth.users(id) on delete restrict,
  previous_portfolio_id uuid not null
    references veto.paper_portfolios(paper_portfolio_id) on delete restrict,
  new_portfolio_id uuid not null
    references veto.paper_portfolios(paper_portfolio_id) on delete restrict,
  previous_enabled boolean not null,
  resulting_enabled boolean not null check (resulting_enabled=false),
  action text not null check(action='PREPARE_DISABLED_AFTER_RESET'),
  reason text not null default 'OPERATOR_VERIFIED_RESET_EPOCH_RECOVERY',
  created_at timestamptz not null default clock_timestamp(),
  constraint handoff_different_portfolios check(previous_portfolio_id<>new_portfolio_id),
  constraint handoff_only_once unique(previous_portfolio_id,new_portfolio_id)
);
alter table veto.paper_autonomy_epoch_handoff_audit enable row level security;
revoke all on veto.paper_autonomy_epoch_handoff_audit from public,anon,authenticated;

create or replace function veto.paper_autonomy_prepare_epoch_handoff(
  p_owner uuid,
  p_expected_previous uuid,
  p_expected_active uuid,
  p_commit boolean default false
) returns jsonb
language plpgsql security definer
set search_path=''
as $fn$
declare
  b veto.paper_autonomy_binding%rowtype;
  old_p veto.paper_portfolios%rowtype;
  new_p veto.paper_portfolios%rowtype;
  v_now timestamptz:=clock_timestamp();
begin
  if p_owner is null or p_expected_previous is null
     or p_expected_active is null or p_expected_previous=p_expected_active then
    raise exception 'PAPER_EPOCH_ARGUMENTS_REQUIRED';
  end if;
  if p_commit is null then raise exception 'EXPLICIT_COMMIT_FLAG_REQUIRED'; end if;

  -- Serialize operator handoff against other binding updates.
  select * into b from veto.paper_autonomy_binding
    where singleton=true for update;
  if not found or b.owner_user_id is distinct from p_owner
    or b.paper_portfolio_id is distinct from p_expected_previous then
    raise exception 'PAPER_EPOCH_BINDING_CHANGED';
  end if;

  select * into old_p from veto.paper_portfolios
   where paper_portfolio_id=p_expected_previous for update;
  select * into new_p from veto.paper_portfolios
   where paper_portfolio_id=p_expected_active for update;
  if old_p.owner_user_id is distinct from p_owner
     or new_p.owner_user_id is distinct from p_owner then
    raise exception 'PAPER_EPOCH_OWNER_MISMATCH';
  end if;
  if old_p.status<>'RESET' or old_p.reset_at is null
    or new_p.status<>'ACTIVE' then
    raise exception 'PAPER_EPOCH_STATES_CHANGED';
  end if;
  if new_p.source_class<>'PAPER_SIMULATED'
    or new_p.capital_authority<>'PAPER_ONLY'
    or new_p.observed_equity_eligible is distinct from false
    or new_p.grants_execution_authority is distinct from false
    or new_p.eligible_for_proof_edge is distinct from false
    or b.source_class<>'PAPER_SIMULATED'
    or b.capital_authority<>'PAPER_ONLY'
    or b.observed_equity_eligible is distinct from false
    or b.grants_execution_authority is distinct from false
    or b.grants_live_execution_authority is distinct from false
    or b.eligible_for_proof_edge is distinct from false then
    raise exception 'PAPER_EPOCH_AUTHORITY_VIOLATION';
  end if;
  if old_p.owner_user_id<>new_p.owner_user_id or
    exists(select 1 from veto.paper_portfolios p
           where p.owner_user_id=p_owner and p.status='ACTIVE'
             and p.paper_portfolio_id<>p_expected_active) then
    raise exception 'PAPER_EPOCH_NOT_UNIQUE_ACTIVE';
  end if;
  -- Handoff is only available at an empty, unreconciled-free boundary.
  -- Even an accepted intent that has not filled blocks the operation.
  if exists(select 1 from veto.paper_execution_intents i
    where i.paper_portfolio_id in (p_expected_previous,p_expected_active))
    or exists(select 1 from veto.paper_portfolio_positions p
    where p.paper_portfolio_id in (p_expected_previous,p_expected_active))
    or exists(select 1 from veto.paper_portfolio_risk_state r
    where r.paper_portfolio_id=p_expected_active)
    or new_p.cash_usd is distinct from new_p.starting_equity_usd
    or new_p.realized_pnl_usd is distinct from 0::numeric
    or new_p.fees_usd is distinct from 0::numeric
    or new_p.funding_usd is distinct from 0::numeric then
    raise exception 'PAPER_EPOCH_NOT_CLEAN';
  end if;
  if exists(select 1 from veto.paper_autonomy_epoch_handoff_audit a
            where a.previous_portfolio_id=p_expected_previous
              and a.new_portfolio_id=p_expected_active) then
    raise exception 'PAPER_EPOCH_ALREADY_PREPARED';
  end if;

  if p_commit then
    -- One atomic switch, via the existing validation trigger. Importantly,
    -- enabled is turned OFF even if the stale previous binding was enabled.
    update veto.paper_autonomy_binding
       set paper_portfolio_id=p_expected_active,
           enabled=false,
           bound_at=v_now,
           bound_by='server-operator:safe-epoch-handoff-v1'
     where singleton=true
       and owner_user_id=p_owner
       and paper_portfolio_id=p_expected_previous;
    if not found then raise exception 'PAPER_EPOCH_CONCURRENT_BINDING_CHANGE';end if;

    insert into veto.paper_autonomy_epoch_handoff_audit(
      owner_user_id,previous_portfolio_id,new_portfolio_id,
      previous_enabled,resulting_enabled,action,reason
    ) values (
      p_owner,p_expected_previous,p_expected_active,
      b.enabled,false,'PREPARE_DISABLED_AFTER_RESET',
      'OPERATOR_VERIFIED_RESET_EPOCH_RECOVERY'
    );
  end if;
  return jsonb_build_object(
    'protocol','VETO_SAFE_PAPER_EPOCH_HANDOFF_V1',
    'status',case when p_commit then 'PREPARED_DISABLED' else 'ELIGIBLE_DRY_RUN' end,
    'previous_epoch_preserved',true,
    'owner_unchanged',true,
    'existing_paper_agent_unaffected',true,
    'new_binding_enabled',false,
    'grants_execution_authority',false,
    'grants_live_execution_authority',false,
    'requires_explicit_paper_activation',true
  );
end;
$fn$;
-- This function is in the private schema and intentionally executable
-- only by its PostgreSQL owner (operator); even service_role is denied.
revoke all on function veto.paper_autonomy_prepare_epoch_handoff(uuid,uuid,uuid,boolean)
 from public,anon,authenticated,service_role;
