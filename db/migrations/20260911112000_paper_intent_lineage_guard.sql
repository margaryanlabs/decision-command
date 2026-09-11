-- Enforce PAPER portfolio lineage at the database boundary.
--
-- Existing SHADOW/observed flows with a NULL cycle paper_portfolio_id are left
-- unchanged. An explicitly PAPER-bound autonomy cycle may materialize an intent
-- only through allocation/execution evidence for the same paper portfolio.

create or replace function veto.enforce_paper_intent_portfolio_lineage()
returns trigger
language plpgsql
security definer
set search_path = veto, public
as $$
declare
  v_cycle_portfolio uuid;
  v_allocation_portfolio uuid;
  v_execution_portfolio uuid;
begin
  if new.autonomy_cycle_id is null then
    return new;
  end if;

  select paper_portfolio_id
    into v_cycle_portfolio
    from veto.bot_autonomy_cycles
   where autonomy_cycle_id = new.autonomy_cycle_id;

  if v_cycle_portfolio is null then
    return new;
  end if;

  if new.paper_portfolio_id is null then
    new.paper_portfolio_id := v_cycle_portfolio;
  elsif new.paper_portfolio_id is distinct from v_cycle_portfolio then
    raise exception 'PAPER_INTENT_PORTFOLIO_MISMATCH';
  end if;

  if new.allocation_id is null or new.execution_plan_id is null then
    raise exception 'PAPER_INTENT_EVIDENCE_REQUIRED';
  end if;

  select paper_portfolio_id
    into v_allocation_portfolio
    from veto.capital_allocation_assessments
   where allocation_id = new.allocation_id;
  select paper_portfolio_id
    into v_execution_portfolio
    from veto.execution_plans
   where execution_plan_id = new.execution_plan_id;

  if v_allocation_portfolio is distinct from v_cycle_portfolio
     or v_execution_portfolio is distinct from v_cycle_portfolio then
    raise exception 'PAPER_INTENT_EVIDENCE_PORTFOLIO_MISMATCH';
  end if;

  return new;
end;
$$;

revoke all on function veto.enforce_paper_intent_portfolio_lineage() from public, anon, authenticated;

drop trigger if exists paper_intent_portfolio_lineage_guard on veto.paper_execution_intents;
create trigger paper_intent_portfolio_lineage_guard
before insert or update of autonomy_cycle_id, allocation_id, execution_plan_id, paper_portfolio_id
on veto.paper_execution_intents
for each row execute function veto.enforce_paper_intent_portfolio_lineage();

comment on function veto.enforce_paper_intent_portfolio_lineage() is
  'Fail-closed PAPER lineage guard: cycle, allocation, plan and intent must reference the same explicitly bound simulated portfolio.';
