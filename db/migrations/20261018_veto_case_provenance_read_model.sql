-- VETO prospective evidence chain, read-only RLS-invoker projection.
-- Trust level: immutable database receipts, NOT exchange signatures.
create or replace view public.veto_discovery_sr_case_proof
with (security_invoker=true) as
with observations as (
 select h.id as hypothesis_id,h.symbol,h.pattern,h.direction,
   h.baseline_request_id,h.quote_received_at,h.registered_at,h.target_at,
   h.entry_price,h.threshold_pct,
   b.price as baseline_source_price,b.observed_at as baseline_source_at,
   o.id as outcome_id,o.status as outcome_status,o.future_request_id,
   o.quote_received_at as future_received_at,o.future_price,
   o.hypothesis_move_pct,o.observed_return_pct,o.assessed_at,
   f.price as future_source_price,f.observed_at as future_source_at,
   p.evaluation as peer_status,p.baseline_peer_count,p.matched_peer_count,
   p.peer_median_move_pct,p.relative_move_pct
 from public.veto_discovery_sr_hypotheses h
 left join public.veto_discovery_sr_ticks b
   on b.request_id=h.baseline_request_id and b.symbol=h.symbol
 left join public.veto_discovery_sr_outcomes o on o.hypothesis_id=h.id
 left join public.veto_discovery_sr_ticks f
   on f.request_id=o.future_request_id and f.symbol=h.symbol
 left join public.veto_discovery_sr_peer_benchmarks p on p.hypothesis_id=h.id
), scored as (
 select observations.*,
   case when entry_price>0 and future_price is not null
     then 100*(future_price::double precision/entry_price::double precision-1) end as recomputed_return,
   (baseline_source_price=entry_price and baseline_source_at=quote_received_at
     and quote_received_at<=registered_at
     and quote_received_at>=registered_at-interval '2 minutes'
     and registered_at<target_at) as valid_baseline
 from observations
), checks as (
 select scored.*,
   case when direction='ABSOLUTE' then abs(recomputed_return)
     when direction='UP' then recomputed_return
     when direction='DOWN' then -recomputed_return end as recomputed_hypothesis_move,
   case when outcome_id is null then null
     when outcome_status='MISSING_FUTURE_QUOTE' then
       (future_request_id is null and future_price is null
       and future_received_at is null and assessed_at>target_at+interval '2 minutes'
       and not exists (
         select 1 from public.veto_discovery_sr_ticks t
         where t.symbol=scored.symbol and t.request_id>scored.baseline_request_id
           and t.observed_at>=scored.target_at
           and t.observed_at<=scored.target_at+interval '2 minutes'))
     when outcome_status in ('SUPPORTED','NOT_SUPPORTED') then
       (future_request_id>baseline_request_id
       and future_source_price=future_price
       and future_source_at=future_received_at
       and future_received_at>=target_at
       and future_received_at<=target_at+interval '2 minutes'
       and future_received_at>registered_at
       and abs(recomputed_return-observed_return_pct)<0.000001)
     else false end as matched_future
 from scored
), verified as (
 select checks.*,
   case when outcome_id is null then null
     when not coalesce(matched_future,false) then false
     when outcome_status='MISSING_FUTURE_QUOTE' then true
     else
       abs(recomputed_hypothesis_move-hypothesis_move_pct)<0.000001
       and (
         (outcome_status='SUPPORTED' and recomputed_hypothesis_move>=threshold_pct::double precision)
         or (outcome_status='NOT_SUPPORTED' and recomputed_hypothesis_move<threshold_pct::double precision)
       ) end as valid_outcome
 from checks
)
select hypothesis_id,symbol,pattern,direction,
  baseline_request_id,quote_received_at,registered_at,target_at,entry_price,
  threshold_pct,baseline_source_price,baseline_source_at,
  outcome_id,outcome_status,future_request_id,future_received_at,future_price,
  observed_return_pct,hypothesis_move_pct,assessed_at,future_source_price,future_source_at,
  peer_status,baseline_peer_count,matched_peer_count,peer_median_move_pct,relative_move_pct,
  coalesce(valid_baseline,false) as baseline_verified,
  valid_outcome as outcome_verified,
  case when not coalesce(valid_baseline,false) then 'BROKEN_BASELINE'
    when outcome_id is null then 'PENDING'
    when coalesce(valid_outcome,false) then 'VERIFIED_DATABASE_CHAIN'
    else 'BROKEN_OUTCOME' end as proof_status
from verified;
revoke all on public.veto_discovery_sr_case_proof from public,anon,authenticated;
grant select on public.veto_discovery_sr_case_proof to anon,authenticated;
