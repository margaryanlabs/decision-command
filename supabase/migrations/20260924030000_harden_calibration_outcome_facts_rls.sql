-- Harden calibration facts in the dedicated VETO production project.
-- Runtime access remains limited to the direct database worker role.

begin;

alter table veto.calibration_outcome_facts enable row level security;

drop policy if exists calibration_outcome_facts_veto_worker_all
  on veto.calibration_outcome_facts;

create policy calibration_outcome_facts_veto_worker_all
  on veto.calibration_outcome_facts
  for all
  to veto_worker
  using (true)
  with check (true);

revoke all on table veto.calibration_outcome_facts from anon, authenticated;

commit;
