-- V117: aggregate read model for closed-loop edge attribution.

create or replace view veto.closed_loop_edge_summary as
select
  count(*)::bigint as trace_count,
  count(*) filter (where edge_stage='REALIZED_NET_EDGE')::bigint as realized_count,
  count(*) filter (where net_edge_bps > 0)::bigint as positive_net_edge_count,
  count(*) filter (where net_edge_bps <= 0)::bigint as non_positive_net_edge_count,
  avg(net_edge_bps) filter (where edge_stage='REALIZED_NET_EDGE') as avg_realized_net_edge_bps,
  percentile_cont(0.5) within group (order by net_edge_bps)
    filter (where edge_stage='REALIZED_NET_EDGE') as median_realized_net_edge_bps,
  avg(realized_execution_cost_bps) filter (where realized_execution_cost_bps is not null) as avg_realized_execution_cost_bps,
  avg(forward_return_bps) filter (where forward_return_bps is not null) as avg_forward_return_bps
from veto.decision_execution_traces;

create or replace view veto.closed_loop_loss_stage_summary as
select
  dominant_loss_stage,
  count(*)::bigint as observations,
  avg(realized_net_edge_bps) as avg_realized_net_edge_bps,
  avg(execution_surprise_bps) as avg_execution_surprise_bps,
  avg(forecast_error_bps) as avg_forecast_error_bps
from veto.edge_attribution_events
where realized_net_edge_bps is not null
group by dominant_loss_stage;

revoke all on veto.closed_loop_edge_summary from anon, authenticated;
revoke all on veto.closed_loop_loss_stage_summary from anon, authenticated;

comment on view veto.closed_loop_edge_summary is
  'Internal proof-of-edge summary after sizing/execution and realized market outcomes.';
comment on view veto.closed_loop_loss_stage_summary is
  'Internal attribution of where expected edge was preserved or lost.';
