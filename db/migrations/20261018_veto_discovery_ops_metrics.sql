-- VETO discovery operator status: additive, append-only 5m health receipts.
-- Raw price evidence remains immutable: this monitors storage rather than
-- silently destroying the underlying scientific source chain.
create table if not exists public.veto_discovery_sr_ops_receipts (
  captured_at timestamptz primary key default clock_timestamp(),
  version text not null default 'veto-discovery-ops-v1',
  collector_state text not null check(collector_state in ('HEALTHY','LAGGING','OFFLINE','CHAIN_ERROR')),
  last_source_at timestamptz,
  recent_ok integer not null check(recent_ok>=0),
  failed_24h integer not null check(failed_24h>=0),
  batches_total bigint not null check(batches_total>=0),
  enrollment_total bigint not null check(enrollment_total>=0),
  outcomes_total bigint not null check(outcomes_total>=0),
  broken_chains bigint not null check(broken_chains>=0),
  raw_tick_bytes bigint not null check(raw_tick_bytes>=0),
  evidence_bytes bigint not null check(evidence_bytes>=0),
  -- Simple measured bytes/day extrapolation, not actual storage invoice.
  estimated_raw_bytes_365d bigint check(estimated_raw_bytes_365d is null or estimated_raw_bytes_365d>=0),
  read_only boolean not null default true check(read_only)
);
alter table public.veto_discovery_sr_ops_receipts enable row level security;
revoke all on public.veto_discovery_sr_ops_receipts from public,anon,authenticated;
grant select on public.veto_discovery_sr_ops_receipts to anon,authenticated;
create policy "public reads discovery ops only" on public.veto_discovery_sr_ops_receipts
  for select to anon,authenticated using(true);
create trigger veto_discovery_ops_immutable before update or delete
  on public.veto_discovery_sr_ops_receipts for each row
  execute function public.veto_discovery_sr_immutable();

create or replace function public.veto_discovery_sr_capture_ops()
returns void language plpgsql security definer set search_path=''
as $$
declare
  v_latest timestamptz;
  v_start timestamptz;
  v_ok integer; v_fail integer; v_batches bigint;
  v_cases bigint;v_outcomes bigint;v_bad bigint;
  v_bytes bigint;v_evidence bigint;v_forecast bigint;
begin
  if not pg_catalog.pg_try_advisory_xact_lock(4761292028) then return; end if;
  select min(t.observed_at),max(t.observed_at) into v_start,v_latest
  from public.veto_discovery_sr_ticks t;
  select count(*) filter(where status='INGESTED'
            and queued_at >= clock_timestamp()-interval '5 minutes'),
         count(*) filter(where status not in ('INGESTED','PENDING')
            and queued_at >= clock_timestamp()-interval '24 hours'),
         count(*) filter(where status='INGESTED')
  into v_ok,v_fail,v_batches from public.veto_discovery_sr_requests;
  select count(*) into v_cases from public.veto_discovery_sr_hypotheses;
  select count(*) into v_outcomes from public.veto_discovery_sr_outcomes;
  select count(*) into v_bad from public.veto_discovery_sr_case_proof
    where proof_status in ('BROKEN_BASELINE','BROKEN_OUTCOME');
  v_bytes:=pg_catalog.pg_total_relation_size('public.veto_discovery_sr_ticks'::regclass);
  v_evidence:=
      pg_catalog.pg_total_relation_size('public.veto_discovery_sr_hypotheses'::regclass)
     +pg_catalog.pg_total_relation_size('public.veto_discovery_sr_outcomes'::regclass)
     +pg_catalog.pg_total_relation_size('public.veto_discovery_sr_peer_benchmarks'::regclass)
     +pg_catalog.pg_total_relation_size('public.veto_discovery_sr_friction_stress'::regclass);
  v_forecast:=case when v_start is not null
    and clock_timestamp()-v_start>=interval '1 hour'
    then pg_catalog.round(v_bytes::numeric
       /greatest(3600,extract(epoch from (clock_timestamp()-v_start)))
       *86400*365)::bigint else null end;
  insert into public.veto_discovery_sr_ops_receipts(
    collector_state,last_source_at,recent_ok,failed_24h,
    batches_total,enrollment_total,outcomes_total,broken_chains,
    raw_tick_bytes,evidence_bytes,estimated_raw_bytes_365d)
  values(
    case when v_bad>0 then 'CHAIN_ERROR'
      when v_latest is null or v_latest < clock_timestamp()-interval '10 minutes' then 'OFFLINE'
      when v_latest<clock_timestamp()-interval '3 minutes' or v_ok<2 then 'LAGGING'
      else 'HEALTHY' end,
    v_latest,v_ok,v_fail,v_batches,v_cases,v_outcomes,v_bad,
    v_bytes,v_evidence,v_forecast
  );
end $$;
revoke all on function public.veto_discovery_sr_capture_ops() from public,anon,authenticated;
select cron.schedule('veto-discovery-ops-5minute','*/5 * * * *',
  'select public.veto_discovery_sr_capture_ops()');
