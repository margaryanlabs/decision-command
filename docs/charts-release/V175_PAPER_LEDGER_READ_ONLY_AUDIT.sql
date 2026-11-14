-- VETO Charts / V175 PAPER LEDGER, READ-ONLY AUDIT
-- Run only in the isolated consumer Charts Supabase project.
-- Public observer runs only. No owner IDs, secrets, DDL or mutations.
-- Differential tolerance: <= 0.00001 USD for entry-basis precision.
-- PnL and fees should match exactly at 6dp. This is NOT proof of alpha,
-- external exchange integrity, or a complete independent hash archive.
with f as (
 select run_id,count(*) as fills,
  count(*) filter(where action='BUY') as buys,
  count(*) filter(where action='CLOSE') as closes,
  coalesce(sum(fee_usd),0)::numeric as fee_total,
  coalesce(sum(pnl_usd),0)::numeric as pnl_total,
  count(*) filter(where fee_usd<0 or qty<=0 or modeled_price<=0 or market_price<=0) as invalid_fill_values,
  count(*) filter(where observed_at>recorded_at+interval '2 seconds') as future_fill_records,
  count(distinct slot) as unique_fill_slots
 from public.veto_chart_paper_fills group by run_id
), t as (
 select run_id,count(*) as ticks,
  count(*) filter(where observed_at>recorded_at+interval '2 seconds' or observed_at>now()) as future_ticks
 from public.veto_chart_paper_ticks group by run_id
), j as (
 -- A modeled execution must be represented by the SAME slot/action in the
 -- decision tick. Historic BUY-on-HALT must be surfaced, not silently erased.
 select f.run_id,
  count(*) filter(where t.run_id is null) as fills_without_tick,
  count(*) filter(where t.run_id is not null
    and t.decision is distinct from f.action) as execution_tick_mismatch,
  count(*) filter(where f.action='BUY'
    and t.decision='HALT') as halt_after_buy_mismatch
 from public.veto_chart_paper_fills f
 left join public.veto_chart_paper_ticks t
   on t.run_id=f.run_id and t.slot=f.slot
 group by f.run_id
), c as (
 select run_id,
  count(*) filter(where event_type='TICK') as hashed_ticks,
  count(*) filter(where event_type='FILL') as hashed_fills
 from public.veto_chart_paper_audit_chain group by run_id
)
select a.strategy,a.status,a.public_observer,
 coalesce(f.fills,0) as fill_count,coalesce(t.ticks,0) as tick_count,
 round((coalesce(f.fee_total,0)-a.fees_usd)::numeric,6) as fee_delta,
 round((coalesce(f.pnl_total,0)-a.realized_usd)::numeric,6) as realized_pnl_delta,
 round(((a.cash_usd+a.qty*coalesce(a.last_price,0))-
   (a.initial_usd+a.realized_usd+
     case when a.qty>0 then a.qty*(coalesce(a.last_price,0)-a.basis_usd)
     else 0 end))::numeric,6) as equity_identity_delta,
 coalesce(j.execution_tick_mismatch,0) as execution_tick_mismatch,
 coalesce(j.halt_after_buy_mismatch,0) as halt_after_buy_mismatch,
 coalesce(j.fills_without_tick,0) as fills_without_tick,
 coalesce(f.invalid_fill_values,0) as invalid_fill_values,
 coalesce(f.future_fill_records,0) as future_fill_records,
 coalesce(t.future_ticks,0) as future_tick_records,
 (coalesce(f.fills,0)-coalesce(f.unique_fill_slots,0)) as duplicate_fill_slots,
 coalesce(c.hashed_ticks,0) as hashed_ticks,
 coalesce(c.hashed_fills,0) as hashed_fills,
 case when coalesce(c.hashed_ticks,0)<coalesce(t.ticks,0) or
   coalesce(c.hashed_fills,0)<coalesce(f.fills,0)
   then 'PARTIAL_AUDIT_HISTORY_NOT_FULLY_VERIFIED'
   else 'AUDIT_EVENT_COUNTS_PRESENT' end as audit_scope,
 case when a.status='RISK_HALTED' and a.qty>0
   then 'RISK_HALTED_WITH_OPEN_POSITION_HISTORICAL_VALUATION'
   when a.status='RUNNING' and a.last_observed_at<now()-interval '160 seconds'
   then 'RUNNING_WITH_STALE_MARK'
   when a.status='RUNNING' then 'RECENT_RUNNING_SNAPSHOT'
   else 'OTHER_HISTORICAL' end as valuation_scope
from public.veto_chart_paper_agents a
left join f on f.run_id=a.id
left join t on t.run_id=a.id
left join j on j.run_id=a.id
left join c on c.run_id=a.id
where a.public_observer is true
order by a.strategy;
