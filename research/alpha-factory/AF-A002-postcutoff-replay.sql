-- AF-A002 research plan registered in private DB on 2026-10-10 15:42:58 UTC.
-- This queries a previously uninspected but ALREADY EXISTING historical time slice.
-- It is NOT prospective/out-of-sample operational testing.
-- Read-only; source is fixed private VETO admission replay evidence.
-- Bounded to newest 15,000 rows, plus one sentinel to detect truncation.
with candidates as materialized (
 select id,event_ts,created_at,decision,score,confidence,evidence,
        forward_return_bps
 from veto.admission_replay_snapshots
 where model_version='admission-v0.3-empirical-edge'
   and created_at >= '2026-10-10T12:40:00Z'::timestamptz
   and created_at < '2026-10-10T15:30:00Z'::timestamptz
   and event_ts >= '2026-10-10T12:40:00Z'::timestamptz
   and event_ts < '2026-10-10T15:30:00Z'::timestamptz
 order by event_ts desc,id desc
 limit 15001
), sample as materialized (
 select * from candidates
 order by event_ts desc,id desc limit 15000
), main as (
 select
   count(*)::integer as n,
   count(*) filter (where decision='ENTER_LONG' or decision='ENTER_SHORT')::integer as enter_n,
   count(*) filter (where decision='WAIT')::integer as wait_n,
   count(*) filter (where decision='VETO')::integer as veto_n,
   count(*) filter (where score < 64)::integer as score_below_64_n,
   count(*) filter (where jsonb_typeof(evidence->'net_edge_bps')='null'
                     or evidence->'net_edge_bps' is null)::integer as missing_net_edge_n,
   count(*) filter (where forward_return_bps is not null)::integer as resolved_label_n,
   round(avg(score),3) as mean_score,
   round(min(score),3) as min_score,
   round(max(score),3) as max_score,
   round(avg(confidence),4) as mean_confidence,
   min(event_ts) as first_event,
   max(event_ts) as last_event
 from sample
), reasons as (
 select reason, count(*)::integer as n
 from sample s cross join lateral jsonb_array_elements_text(
   case when jsonb_typeof(s.evidence->'review_reasons')='array'
        then s.evidence->'review_reasons' else '[]'::jsonb end
 ) r(reason)
 group by reason
), buckets as (
 select (to_timestamp(floor(extract(epoch from event_ts)/600)*600) at time zone 'UTC') as bucket_utc,
        count(*)::integer n,
        count(*) filter(where decision in('ENTER_LONG','ENTER_SHORT'))::integer enter_n,
        count(*) filter(where decision='WAIT')::integer wait_n,
        count(*) filter(where decision='VETO')::integer veto_n,
        count(*) filter(where score<64)::integer below_64_n
 from sample group by 1
)
select jsonb_build_object(
  'protocol','alpha-factory-empirical-a002-v1',
  'sample_limit',15000,
  'potential_truncation', (select count(*)>15000 from candidates),
  'main',(select to_jsonb(m) from main m),
  'reason_counts',coalesce((select jsonb_object_agg(reason,n) from reasons),'{}'::jsonb),
  'buckets',coalesce((select jsonb_agg(
    jsonb_build_object(
     'time',bucket_utc,'n',n,'wait',wait_n,'veto',veto_n,'enter',enter_n,'below_64',below_64_n)
     order by bucket_utc) from buckets),'[]'::jsonb)
) as research_observation;
