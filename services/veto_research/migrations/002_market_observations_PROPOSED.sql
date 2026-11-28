-- PROPOSED ONLY: dedicated Genesis research database, after 001_genesis.sql.
-- Never auto-apply from worker/bootstrap. Review role grants and backup first.
begin;
create table genesis.market_observations (
    symbol text not null check (symbol in ('BTCUSDT','ETHUSDT','SOLUSDT')),
    observed_ms bigint not null check (observed_ms >= 1000000000000 and observed_ms % 3600000 = 0),
    source_commit text not null check (source_commit ~ '^[0-9a-f]{40}$'),
    state text not null default 'reserved' check (state in ('reserved','complete','failed')),
    created_at timestamptz not null default clock_timestamp(),
    finished_at timestamptz,
    artifact_id text check (artifact_id ~ '^[0-9a-f]{64}$'),
    evidence_id text check (evidence_id ~ '^[0-9a-f]{64}$'),
    raw_sha256 text check (raw_sha256 ~ '^[0-9a-f]{64}$'),
    elapsed_ms double precision check (elapsed_ms >= 0 and elapsed_ms < 'Infinity'::float8),
    failure_code text check (failure_code in ('SOURCE_HTTP','EVIDENCE_REJECTED','STORAGE_OR_RUNTIME')),
    primary key (symbol, observed_ms),
    unique (symbol, observed_ms, evidence_id),
    check (
        (state = 'reserved' and finished_at is null and artifact_id is null and evidence_id is null
           and raw_sha256 is null and elapsed_ms is null and failure_code is null)
        or (state = 'complete' and finished_at is not null and artifact_id is not null and evidence_id is not null
           and raw_sha256 is not null and elapsed_ms is not null and failure_code is null)
        or (state = 'failed' and finished_at is not null and artifact_id is null and evidence_id is null
           and raw_sha256 is null and elapsed_ms is not null and failure_code is not null)
    )
);
create index market_observations_history on genesis.market_observations (symbol,observed_ms desc)
    where state = 'complete';
alter table genesis.market_observations enable row level security;
revoke all on genesis.market_observations from public;
grant select on genesis.market_observations to veto_research_worker;
grant insert(symbol,observed_ms,source_commit) on genesis.market_observations to veto_research_worker;
grant update(state,finished_at,artifact_id,evidence_id,raw_sha256,elapsed_ms,failure_code)
    on genesis.market_observations to veto_research_worker;
create policy market_observation_worker_read on genesis.market_observations
    for select to veto_research_worker using (true);
create policy market_observation_worker_reserve on genesis.market_observations
    for insert to veto_research_worker with check (state = 'reserved');
create policy market_observation_worker_finish on genesis.market_observations
    for update to veto_research_worker using (state = 'reserved')
    with check (state in ('complete','failed'));
-- No API/reviewer grant yet. No actor data, orders, model promotion or account information.
commit;
