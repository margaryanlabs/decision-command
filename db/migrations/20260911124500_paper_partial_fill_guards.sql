-- Database-boundary guards for modeled PAPER multi-fill execution.
-- No LIVE authority is created here.

create or replace function veto.enforce_paper_fill_budget()
returns trigger
language plpgsql
security definer
set search_path = veto, public
as $$
declare
  v_approved numeric;
  v_mode text;
  v_gate text;
  v_existing numeric;
  v_tolerance numeric;
begin
  select approved_notional_usd, mode, gate_decision
    into v_approved, v_mode, v_gate
    from veto.paper_execution_intents
   where intent_id = new.intent_id;

  if v_approved is null or v_mode <> 'PAPER' or v_gate <> 'ACCEPT' then
    raise exception 'PAPER_FILL_WITHOUT_ACCEPTED_PAPER_INTENT';
  end if;

  select coalesce(sum(filled_notional_usd), 0)
    into v_existing
    from veto.paper_execution_fills
   where intent_id = new.intent_id
     and (tg_op = 'INSERT' or fill_id is distinct from new.fill_id);

  v_tolerance := greatest(0.01::numeric, v_approved * 0.000001::numeric);
  if v_existing + new.filled_notional_usd > v_approved + v_tolerance then
    raise exception 'PAPER_FILL_BUDGET_EXCEEDED';
  end if;
  return new;
end;
$$;

revoke all on function veto.enforce_paper_fill_budget() from public, anon, authenticated;

drop trigger if exists paper_fill_budget_guard on veto.paper_execution_fills;
create trigger paper_fill_budget_guard
before insert or update of intent_id, filled_notional_usd
on veto.paper_execution_fills
for each row execute function veto.enforce_paper_fill_budget();

create or replace function veto.guard_paper_outcome_on_reconciliation()
returns trigger
language plpgsql
security definer
set search_path = veto, public
as $$
begin
  if new.paper_intent_id is not null and new.outcome_scope = 'PAPER_MODELED' and exists (
    select 1
      from veto.paper_execution_reconciliation_findings r
     where r.intent_id = new.paper_intent_id
       and r.state = 'HALT'
  ) then
    return null;
  end if;
  return new;
end;
$$;

revoke all on function veto.guard_paper_outcome_on_reconciliation() from public, anon, authenticated;

drop trigger if exists paper_outcome_reconciliation_guard on veto.execution_outcomes;
create trigger paper_outcome_reconciliation_guard
before insert or update of paper_intent_id, outcome_scope
on veto.execution_outcomes
for each row execute function veto.guard_paper_outcome_on_reconciliation();

comment on function veto.enforce_paper_fill_budget() is
  'Fail-closed PAPER guard: cumulative modeled fills cannot exceed approved intent notional.';
comment on function veto.guard_paper_outcome_on_reconciliation() is
  'Suppresses PAPER modeled outcomes whenever any reconciliation/accounting layer has HALTed the intent.';