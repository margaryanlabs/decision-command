-- Dedicated Intelligence database ONLY. Do not apply to Charts.
begin;
create table genesis.council_runs (
  actor uuid not null,
  request_key uuid not null,
  scope_hash text not null check (scope_hash ~ '^[0-9a-f]{64}$'),
  status text not null default 'pending' check (status in ('pending','finished')),
  run_id uuid unique,
  report jsonb,
  report_hash text check (report_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default clock_timestamp(),
  finished_at timestamptz,
  primary key(actor,request_key),
  check ((status='pending' and run_id is null and report is null and report_hash is null and finished_at is null)
      or (status='finished' and run_id is not null and report is not null and report_hash is not null and finished_at is not null)),
  check (report is null or (jsonb_typeof(report)='object' and octet_length(report::text)<=350000
    and report->>'decision'='WAIT' and report->'authorizes_trade'='false'::jsonb
    and report->>'run_id'=run_id::text))
);
create index council_runs_actor_recent_idx on genesis.council_runs(actor,finished_at desc) where status='finished';
alter table genesis.council_runs enable row level security;
alter table genesis.council_runs force row level security;
revoke all on genesis.council_runs from public;
grant select on genesis.council_runs to veto_research_api;
grant insert(actor,request_key,scope_hash) on genesis.council_runs to veto_research_api;
grant update(status,run_id,report,report_hash,finished_at) on genesis.council_runs to veto_research_api;
create policy council_owner_read on genesis.council_runs for select to veto_research_api
  using (actor::text=current_setting('genesis.actor',true));
create policy council_owner_reserve on genesis.council_runs for insert to veto_research_api
  with check (actor::text=current_setting('genesis.actor',true) and status='pending');
create policy council_owner_finish on genesis.council_runs for update to veto_research_api
  using (actor::text=current_setting('genesis.actor',true) and status='pending')
  with check (actor::text=current_setting('genesis.actor',true) and status='finished');
commit;
