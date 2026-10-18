-- VETO prospective independent-control layer, additive migration.
-- Immutable matching cohort: all peers eligible in the FIRST (baseline)
-- Hyperliquid database HTTP receipt, not a retrospectively chosen winner.
-- Follow-up: same independent future response ID and time as case settlement.
-- This is a descriptive, gross, same-venue control, NOT validated trading alpha.

create table if not exists public.veto_discovery_sr_peer_benchmarks (
  hypothesis_id uuid primary key references public.veto_discovery_sr_hypotheses(id),
  outcome_id uuid not null unique references public.veto_discovery_sr_outcomes(id),
  protocol text not null default 'veto-peer-matched-control-v1'
    check (protocol='veto-peer-matched-control-v1'),
  source text not null default 'HYPERLIQUID_PGNET' check (source='HYPERLIQUID_PGNET'),
  evaluation text not null check (evaluation in ('PAIRED','INSUFFICIENT_PEERS')),
  baseline_peer_count integer not null check (baseline_peer_count >= 0),
  matched_peer_count integer not null check (matched_peer_count >= 0),
  peer_median_move_pct double precision,
  target_move_pct double precision not null,
  relative_move_pct double precision,
  future_request_id bigint not null references public.veto_discovery_sr_requests(request_id),
  future_received_at timestamptz not null,
  assessed_at timestamptz not null default clock_timestamp(),
  research_only boolean not null default true check (research_only=true),
  constraint sr_peer_match_truth check (
    (evaluation='INSUFFICIENT_PEERS' and matched_peer_count<8
      and peer_median_move_pct is null and relative_move_pct is null)
    or
    (evaluation='PAIRED' and matched_peer_count>=8 and baseline_peer_count>=8
      and peer_median_move_pct is not null and relative_move_pct is not null)
  )
);

alter table public.veto_discovery_sr_peer_benchmarks enable row level security;
revoke all on public.veto_discovery_sr_peer_benchmarks from public,anon,authenticated;
grant select on public.veto_discovery_sr_peer_benchmarks to anon,authenticated;
create policy "public read-only peer research" on public.veto_discovery_sr_peer_benchmarks
  for select to anon,authenticated using (true);
create trigger veto_discovery_sr_peer_benchmark_immutable
  before update or delete on public.veto_discovery_sr_peer_benchmarks
  for each row execute function public.veto_discovery_sr_immutable();

create or replace function public.veto_discovery_sr_score_peers()
returns integer
language plpgsql security definer set search_path=''
as $$
declare inserted integer := 0;
begin
  -- An outcome is only eligible once frozen and independently settled.
  -- Peer membership is fixed using the stored same-source baseline response.
  -- No arbitrary later returns; future prices must share the primary outcome's
  -- exact future request ID.
  with unfinished as (
    select h.id as hypothesis_id, h.baseline_request_id, h.symbol, h.direction,
      o.id as outcome_id, o.future_request_id, o.quote_received_at,
      o.hypothesis_move_pct as primary_move_pct
    from public.veto_discovery_sr_outcomes o
    join public.veto_discovery_sr_hypotheses h on h.id=o.hypothesis_id
    where o.status in ('SUPPORTED','NOT_SUPPORTED')
      and o.future_request_id is not null
      and o.quote_received_at is not null
      and o.hypothesis_move_pct is not null
      and h.registered_at<o.quote_received_at
      and not exists (
        select 1 from public.veto_discovery_sr_peer_benchmarks x where x.hypothesis_id=h.id
      )
    order by o.assessed_at asc,o.id
    limit 150
  ), peers as (
    select u.*,
      selected.baseline_peers,selected.matched_peers,selected.median_peer_move
    from unfinished u
    cross join lateral (
      select count(*)::integer as baseline_peers,
        count(fut.price)::integer as matched_peers,
        percentile_cont(.5) within group (
          order by (
            case
              when fut.price is null then null
              when u.direction='ABSOLUTE' then abs(100.0*(fut.price::double precision/b.price::double precision-1))
              when u.direction='UP' then 100.0*(fut.price::double precision/b.price::double precision-1)
              else -100.0*(fut.price::double precision/b.price::double precision-1)
            end
          )
        ) as median_peer_move
      from public.veto_discovery_sr_ticks b
      left join public.veto_discovery_sr_ticks fut
        on fut.request_id=u.future_request_id and fut.symbol=b.symbol
      where b.request_id=u.baseline_request_id
        and b.symbol<>u.symbol
        and b.volume24h_usd>=5000000 and b.oi_usd>=2000000
    ) selected
  )
  insert into public.veto_discovery_sr_peer_benchmarks (
    hypothesis_id,outcome_id,evaluation,baseline_peer_count,matched_peer_count,
    peer_median_move_pct,target_move_pct,relative_move_pct,future_request_id,future_received_at
  )
  select
    p.hypothesis_id,p.outcome_id,
    case when p.matched_peers>=8 then 'PAIRED' else 'INSUFFICIENT_PEERS' end,
    p.baseline_peers,p.matched_peers,
    case when p.matched_peers>=8 then p.median_peer_move end,
    p.primary_move_pct,
    case when p.matched_peers>=8 then p.primary_move_pct-p.median_peer_move end,
    p.future_request_id,p.quote_received_at
  from peers p
  on conflict (hypothesis_id) do nothing;
  get diagnostics inserted=row_count;
  return inserted;
end $$;

revoke all on function public.veto_discovery_sr_score_peers() from public,anon,authenticated;

select cron.schedule('veto-discovery-peer-controls-minute','* * * * *',
 'select public.veto_discovery_sr_score_peers()');
