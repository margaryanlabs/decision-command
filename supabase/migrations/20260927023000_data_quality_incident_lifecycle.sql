-- Additive lifecycle contract for data-quality incidents.
-- Historical event rows are preserved; only their lifecycle metadata is made explicit.

alter table veto.data_quality_incidents
  add column if not exists incident_key text,
  add column if not exists incident_class text,
  add column if not exists incident_segment text,
  add column if not exists lifecycle_state text,
  add column if not exists opened_at timestamptz,
  add column if not exists last_seen_at timestamptz,
  add column if not exists recovery_started_at timestamptz,
  add column if not exists occurrence_count bigint not null default 1,
  add column if not exists recurrence_count bigint not null default 0,
  add column if not exists affected_events bigint,
  add column if not exists max_lag_seconds double precision;

update veto.data_quality_incidents
   set opened_at=coalesce(opened_at,detected_at),
       last_seen_at=coalesce(last_seen_at,detected_at),
       lifecycle_state=coalesce(
         lifecycle_state,
         case when resolved_at is null then 'ACTIVE' else 'RESOLVED' end
       ),
       occurrence_count=greatest(coalesce(occurrence_count,1),1),
       recurrence_count=greatest(coalesce(recurrence_count,0),0)
 where incident_type='AUXILIARY_FEED';

do $
begin
  if not exists (
    select 1
      from pg_constraint
     where conname='data_quality_incidents_lifecycle_state_check'
       and conrelid='veto.data_quality_incidents'::regclass
  ) then
    alter table veto.data_quality_incidents
      add constraint data_quality_incidents_lifecycle_state_check
      check (
        lifecycle_state is null
        or lifecycle_state in ('OPEN','ACTIVE','RECOVERING','RESOLVED')
      ) not valid;
  end if;
end $;

alter table veto.data_quality_incidents
  validate constraint data_quality_incidents_lifecycle_state_check;

create unique index if not exists data_quality_incidents_active_incident_key_uidx
  on veto.data_quality_incidents (incident_key)
  where resolved_at is null and incident_key is not null;

create index if not exists data_quality_incidents_lifecycle_open_idx
  on veto.data_quality_incidents (lifecycle_state,last_seen_at desc)
  where resolved_at is null;
