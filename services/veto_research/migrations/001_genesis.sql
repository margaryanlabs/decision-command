-- Apply to a dedicated Intelligence database only. API and worker use distinct login roles.
begin;
create schema if not exists genesis;
revoke all on schema genesis from public;

create table genesis.datasets (
  id text primary key check (id ~ '^[0-9a-f]{64}$'),
  manifest jsonb not null,
  created_at timestamptz not null default clock_timestamp()
);

create table genesis.research_jobs (
  id uuid primary key default gen_random_uuid(),
  actor uuid not null,
  dataset_id text not null references genesis.datasets,
  kind text not null check (kind in ('wait_study','outcome_challenger')),
  protocol_version text not null,
  request_key text not null,
  specification jsonb not null,
  status text not null default 'queued' check (status in ('queued','running','complete','failed')),
  lease uuid,
  lease_expires_at timestamptz,
  attempts smallint not null default 0 check (attempts between 0 and 3),
  evidence jsonb,
  failure_code text,
  created_at timestamptz not null default clock_timestamp(),
  completed_at timestamptz,
  unique(actor, request_key),
  check ((status = 'running') = (lease is not null and lease_expires_at is not null)),
  check ((status = 'complete') = (evidence is not null))
);
create index research_jobs_worker_idx on genesis.research_jobs (created_at) where status in ('queued','running');
create index research_jobs_actor_idx on genesis.research_jobs (actor, created_at desc);

create table genesis.decision_receipts (
  actor uuid not null,
  source_id text not null,
  observed_at timestamptz not null,
  available_at timestamptz not null,
  symbol text not null check (symbol in ('BTCUSDT','ETHUSDT')),
  interval text not null check (interval in ('15m','1h','4h')),
  mode text not null check (mode in ('paper','live','research')),
  verdict text not null check (verdict in ('WAIT','NO_TRADE','ENTER_CANDIDATE')),
  reason_code text not null check (reason_code ~ '^[A-Z0-9_]{2,64}$'),
  regime text not null check (regime ~ '^[A-Z0-9_]{2,64}$'),
  evidence_hash text not null check (evidence_hash ~ '^[0-9a-f]{64}$'),
  primary key(actor, source_id),
  check (observed_at <= available_at)
);
create index decision_receipts_lookup_idx on genesis.decision_receipts (actor, symbol, interval, available_at desc);

create table genesis.models (
  id text primary key check (id ~ '^[0-9a-f]{64}$'),
  research_job uuid unique not null references genesis.research_jobs,
  actor uuid not null,
  trained_until_ms bigint not null,
  artifact text not null check (artifact ~ '^[0-9a-f]{64}$'),
  evaluation jsonb not null,
  created_at timestamptz not null default clock_timestamp()
);

create table genesis.model_reviews (
  id uuid primary key default gen_random_uuid(),
  candidate text not null references genesis.models,
  reviewer uuid not null,
  state text not null check (state in ('shadow_approved','shadow_rejected','research_champion_approved','revoked')),
  justification text not null check (length(justification) between 20 and 1000),
  evidence_hash text not null check (evidence_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default clock_timestamp()
);

create table genesis.service_limits (
  actor uuid not null,
  action text not null check (action in ('copilot','research')),
  day date not null,
  used integer not null check (used > 0),
  primary key (actor,action,day)
);

alter table genesis.research_jobs enable row level security;
alter table genesis.decision_receipts enable row level security;
alter table genesis.models enable row level security;
alter table genesis.model_reviews enable row level security;
alter table genesis.service_limits enable row level security;

-- Group roles are granted to separate login roles by the provisioning operator.
do $roles$
begin
  if not exists (select 1 from pg_roles where rolname='veto_research_api') then
    create role veto_research_api nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname='veto_research_worker') then
    create role veto_research_worker nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname='veto_research_reviewer') then
    create role veto_research_reviewer nologin;
  end if;
end
$roles$;

grant usage on schema genesis to veto_research_api, veto_research_worker, veto_research_reviewer;
grant select on genesis.datasets,genesis.research_jobs,genesis.decision_receipts,genesis.models,genesis.model_reviews to veto_research_api;
grant insert (actor,dataset_id,kind,protocol_version,request_key,specification) on genesis.research_jobs to veto_research_api;
grant select,insert,update on genesis.service_limits to veto_research_api;
grant select,insert on genesis.datasets,genesis.decision_receipts,genesis.models to veto_research_worker;
grant select,update on genesis.research_jobs to veto_research_worker;
grant select on genesis.research_jobs,genesis.models,genesis.datasets to veto_research_reviewer;
grant select,insert on genesis.model_reviews to veto_research_reviewer;
create policy review_registry on genesis.model_reviews to veto_research_reviewer using (true) with check (true);
create policy reviews_owner on genesis.model_reviews for select to veto_research_api using (
  exists (select 1 from genesis.models where id=candidate and actor::text=current_setting('genesis.actor',true))
);
create policy jobs_review on genesis.research_jobs for select to veto_research_reviewer using (status='complete');
create policy models_review on genesis.models for select to veto_research_reviewer using (true);

create policy jobs_owner on genesis.research_jobs to veto_research_api
  using (actor::text = current_setting('genesis.actor',true))
  with check (actor::text = current_setting('genesis.actor',true) and status='queued');
create policy receipts_owner on genesis.decision_receipts for select to veto_research_api
  using (actor::text = current_setting('genesis.actor',true));
create policy models_owner on genesis.models for select to veto_research_api
  using (actor::text = current_setting('genesis.actor',true));
create policy limits_owner on genesis.service_limits to veto_research_api
  using (actor::text = current_setting('genesis.actor',true))
  with check (actor::text = current_setting('genesis.actor',true));
create policy jobs_worker on genesis.research_jobs to veto_research_worker using (true) with check (true);
create policy decisions_ingest on genesis.decision_receipts to veto_research_worker using (true) with check (true);
create policy models_worker on genesis.models to veto_research_worker using (true) with check (true);
commit;
