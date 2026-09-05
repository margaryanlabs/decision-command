-- Production preflight: 6k+ signal observations retained; backtest_runs=0.
-- All existing action values and FKs preserved; no table/data replacement.
-- Rollback: keep widened vocabulary while upgraded writers are active. Detach only
-- trg_record_regime_stability if it fails; preserve every accumulated observation.
set local lock_timeout='5s';
set local statement_timeout='30s';
-- Widen the historical vocabulary; every existing value remains valid.
alter table veto.signal_observations drop constraint signal_observations_action_check;
alter table veto.signal_observations add constraint signal_observations_action_check check (action in ('WAIT','SKIP','REDUCE_SIZE','LOWER_LEVERAGE','LIMIT_PREFERRED','DO_NOT_CHASE','EXECUTION_ACCEPTABLE','WATCH','WAIT_OR_REDUCE','SETUP_OBSERVABLE','ENTER_LONG','ENTER_SHORT','VETO')) not valid;
alter table veto.signal_observations validate constraint signal_observations_action_check;
-- The original proof FK remains intact. Register the exact runtime writers.
insert into veto.legacy_model_versions(version,status,feature_schema_version,params,notes) values
('admission-v0.2','research','microstructure-v3','{"source":"veto_intelligence/engine.py","execution_enabled":false}'::jsonb,'Persisted admission observations; research evidence only. No claim of validated edge.'),
('safety-v0.2','research','microstructure-v3','{"source":"veto_intelligence/engine.py","execution_enabled":false}'::jsonb,'Observed market safety calibration; not a trading strategy.') on conflict(version) do nothing;
-- The V189 collision repair removed the V190 trigger from the canonical table.
drop trigger if exists trg_record_regime_stability on veto.regime_snapshots;
create trigger trg_record_regime_stability after insert or update on veto.regime_snapshots for each row when (new.observed_at is not null) execute function veto.record_regime_stability_assessment();
