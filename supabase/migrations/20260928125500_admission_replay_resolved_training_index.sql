-- Empirical admission-edge training repeatedly reads recent resolved rows
-- for one model version. Keep this partial index narrow so the hot unresolved
-- replay-write path does not pay unnecessary index cost.
create index if not exists admission_replay_resolved_training_idx
  on veto.admission_replay_snapshots(model_version,event_ts desc,id desc)
  where forward_return_bps is not null
    and resolved_at is not null;

comment on index veto.admission_replay_resolved_training_idx is
  'Fast path for bounded empirical-edge refresh over matured admission replay rows.';
