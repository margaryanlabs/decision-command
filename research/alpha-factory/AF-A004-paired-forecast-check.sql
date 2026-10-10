-- A004 post-hoc, descriptive only. Not a preregistered trade rule or backtest.
-- Compare paired counterfactual directions on same closed historic 20-minute window.
-- No claimed point-in-time training attestation: a published candidate curve
-- or same-period replay cannot prove independent predictive ability.
with candidates as materialized(
 select id,symbol,event_ts,estimated_cost_bps,forward_return_bps,
 evidence->>'candidate_direction' as direction,
 (evidence->'edge_forecast'->>'available')::boolean as available,
 (evidence->'edge_forecast'->>'directional_edge_bps')::numeric as forecast
 from veto.admission_replay_snapshots
 where model_version='admission-v0.3-empirical-edge'
 and event_ts >= '2026-10-10T17:35:00Z' and event_ts < '2026-10-10T17:55:00Z'
 and created_at >= '2026-10-10T17:35:00Z' and created_at < '2026-10-10T17:55:00Z'
 order by event_ts desc,id desc limit 12000
), paired as(
 select symbol,event_ts,count(*) as n,
 bool_and(available) both_available,
 bool_and(forward_return_bps is not null) both_resolved,
 max(forecast) filter(where direction='long') long_signal,
 max(forecast) filter(where direction='short') short_signal,
 max(forward_return_bps) filter(where direction='long') market_return_bps,
 max(estimated_cost_bps) filter(where direction='long') long_cost_bps,
 max(estimated_cost_bps) filter(where direction='short') short_cost_bps
 from candidates group by symbol,event_ts
), choice as (
 select *,
 case when long_signal>short_signal then market_return_bps-long_cost_bps
      when short_signal>long_signal then -market_return_bps-short_cost_bps end as simulated_selected_net,
 case when long_signal>short_signal then 'LONG'
      when short_signal>long_signal then 'SHORT' else 'TIE' end as selected_direction
 from paired where n=2 and both_available and both_resolved
), windows as(
 select date_bin('5 minutes'::interval,event_ts,'2026-10-10T17:35:00Z'::timestamptz) as bucket_utc,
 count(*)::int n,
 count(*) filter(where selected_direction='LONG')::int chose_long,
 count(*) filter(where selected_direction='SHORT')::int chose_short,
 round(avg(simulated_selected_net),4) as retrospective_selected_mean_net_bps,
 round(avg(market_return_bps-long_cost_bps),4) as all_long_baseline_mean_net_bps,
 round(avg(-market_return_bps-short_cost_bps),4) as all_short_baseline_mean_net_bps,
 count(*) filter(where simulated_selected_net>0)::int retrospective_positive_outcomes
 from choice group by 1
)
select jsonb_build_object(
 'scope','AF-A004_POST_HOC_NONINDEPENDENT_COMPARISON',
 'event_count',(select count(*) from choice),
 'matched_two_sided_pair_count',(select count(*) from paired where n=2),
 'chosen_long',(select count(*) from choice where selected_direction='LONG'),
 'chosen_short',(select count(*) from choice where selected_direction='SHORT'),
 'ties',(select count(*) from choice where selected_direction='TIE'),
 'mean_selected_counterfactual_bps',(select round(avg(simulated_selected_net),4) from choice),
 'mean_all_long_baseline_bps',(select round(avg(market_return_bps-long_cost_bps),4) from choice),
 'mean_all_short_baseline_bps',(select round(avg(-market_return_bps-short_cost_bps),4) from choice),
 'positive_selected_events',(select count(*) from choice where simulated_selected_net>0),
 'window_breakdown',(select coalesce(jsonb_agg(to_jsonb(w) order by bucket_utc),'[]'::jsonb) from windows w),
 'caution','Retrospective simulation only. Training information must be point-in-time attested before any validated edge or statistical significance claim.'
) as comparison;