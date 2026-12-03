-- VETO AF-P002: harmless READ-ONLY native scheduler inspection.
-- Does NOT alter jobs or any private research source.
select now() as checked_utc,jobid,jobname,schedule,active,
       encode(extensions.digest(convert_to(command,'UTF8'),'sha256'),'hex') as command_sha256
from cron.job
where jobname in('veto-alpha-p002-capture','veto-alpha-p002-mature')
order by jobid;

-- Confirm *executed* runs; having active jobs alone does not prove running.
select jobid,status,return_message,start_time,end_time
from cron.job_run_details
where jobid in(
  select jobid from cron.job
  where jobname in('veto-alpha-p002-capture','veto-alpha-p002-mature')
)
order by start_time desc limit 20;

-- Source hypothesis, first genuine pre-label capture, later source outcome.
select stream_id,event_kind,count(*)::int receipts,min(observed_at) first_receipt,max(observed_at) last_receipt
from veto.alpha_factory_research_memory
where stream_id='alpha-factory.prospective-p002'
group by stream_id,event_kind order by event_kind;

-- Independent SHA-chain recomputation for the source stream.
with chain as (
 select stream_id,sequence_number,row_sha256,prev_sha256,
  lag(row_sha256) over(partition by stream_id order by sequence_number) previous_hash,
  encode(extensions.digest(convert_to(jsonb_build_array(
   'alpha-factory-research-memory-v1',
   stream_id,sequence_number,idempotency_key,event_kind,
   hypothesis_id,dataset_sha256,payload,prev_sha256
  )::text,'UTF8'),'sha256'),'hex') calculated
 from veto.alpha_factory_research_memory
 where stream_id='alpha-factory.prospective-p002'
)
select count(*)::int events,
 bool_and(row_sha256=calculated) sha_verified,
 bool_and(prev_sha256=coalesce(previous_hash,repeat('0',64))) links_verified
from chain;
