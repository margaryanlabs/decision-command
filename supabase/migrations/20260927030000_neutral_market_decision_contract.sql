-- Add NEUTRAL as an explicit selected-action reference for public market
-- decisions. Existing LONG/SHORT rows remain valid and immutable.
alter table veto.decision_records
  drop constraint decision_records_direction_check;

alter table veto.decision_records
  add constraint decision_records_direction_check
  check (direction = any (array['LONG','SHORT','NEUTRAL']));
