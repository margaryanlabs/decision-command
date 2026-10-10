-- Separate privileged database projection from the public Data API surface.
-- This hardens the previously applied 014 base migration without exposing
-- any research ledger table to browser roles.
create schema if not exists veto_forward_projection;
revoke all on schema veto_forward_projection from public,anon,authenticated;
create or replace function veto_forward_projection.published_snapshot()
returns jsonb
language sql stable security definer
set search_path=''
as $$
  select jsonb_build_object(
    'schemaVersion',1,
    'researchAuthority','NOT_VALIDATED',
    'tradingEnabled',false,
    'dataAuthenticity','UNVERIFIED_CANONICAL_FEATURE',
    'protocol',r.protocol,
    'runKey',r.run_key,
    'status',r.status,
    'symbol',r.symbol,
    'sourceClass',r.source_class,
    'startingEquityUsd',r.starting_equity_usd,
    'feeBps',r.fee_bps,
    'slippageBps',r.slippage_bps,
    'maxDrawdownLimitPct',r.maximum_drawdown_pct,
    'observationCount',r.observation_count,
    'precommittedAt',r.precommitted_at,
    'lastMarketTs',r.last_market_ts,
    'lastReceivedAt',r.last_received_at,
    'models',coalesce((
      select jsonb_agg(jsonb_build_object(
        'strategy',m.strategy,'cashUsd',m.cash_usd,'quantity',m.quantity,
        'costBasisUsd',m.cost_basis_usd,'feesUsd',m.fees_usd,
        'realizedPnlUsd',m.realized_pnl_usd,'halted',m.halted,
        'equityCurve',coalesce((
          select jsonb_agg(jsonb_build_object(
            'time',recent.market_ts,'equityUsd',recent.equity_usd,
            'drawdownPct',recent.drawdown_pct,
            'exposureUsd',recent.virtual_exposure_usd
          ) order by recent.market_ts)
          from (
            select p.market_ts,p.equity_usd,p.drawdown_pct,p.virtual_exposure_usd
              from veto.research_forward_equity_points p
             where p.run_key=r.run_key and p.strategy=m.strategy
             order by p.market_ts desc limit 120
          ) recent
        ),'[]'::jsonb)
      ) order by m.strategy)
      from veto.research_forward_models m where m.run_key=r.run_key
    ),'[]'::jsonb)
  )
  from veto.research_forward_runs r
  where r.publish_public=true and r.status in ('ACTIVE','HALTED')
    and r.observation_count>0
  order by r.updated_at desc
  limit 1;
$$;
revoke all on function veto_forward_projection.published_snapshot() from public,anon,authenticated;
grant usage on schema veto_forward_projection to anon,authenticated;
grant execute on function veto_forward_projection.published_snapshot() to anon,authenticated;

-- The public-facing RPC runs with the caller's rights. The only definer
-- function lives in a dedicated schema NOT listed in Data API exposed schemas.
create or replace function public.veto_research_forward_public_snapshot()
returns jsonb language sql stable security invoker
set search_path=''
as $$select veto_forward_projection.published_snapshot();$$;
revoke all on function public.veto_research_forward_public_snapshot() from public,anon,authenticated;
grant execute on function public.veto_research_forward_public_snapshot() to anon,authenticated;
comment on function public.veto_research_forward_public_snapshot() is
'INVOCATION ONLY: read-only public wrapper for explicitly operator-published research results. Runs as caller, never grants research table access or live trading authority.';
