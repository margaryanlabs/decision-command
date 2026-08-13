-- V72 Proof-of-Edge read model
-- Aggregated research evidence only; no execution controls or private portfolio data.
create table if not exists public.veto_proof_edge_latest (
  model_version text primary key,
  generated_at timestamptz not null,
  horizon text not null,
  sample_size integer not null default 0,
  verdict text not null,
  pass_rate numeric,
  stable_regimes integer not null default 0,
  weak_regimes text[] not null default '{}',
  expectancy_bps numeric,
  profit_factor numeric,
  max_drawdown_bps numeric,
  calibration_error numeric,
  false_veto_rate numeric,
  updated_at timestamptz not null default now()
);
alter table public.veto_proof_edge_latest enable row level security;
revoke all on public.veto_proof_edge_latest from anon, authenticated;
grant select on public.veto_proof_edge_latest to anon, authenticated;
drop policy if exists veto_proof_edge_read on public.veto_proof_edge_latest;
create policy veto_proof_edge_read on public.veto_proof_edge_latest for select to anon, authenticated using (true);
create or replace function veto.sync_proof_edge_readmodel() returns trigger language plpgsql security definer set search_path=public,veto as $$
declare wf jsonb; edge jsonb; cfg jsonb;
begin
  cfg:=coalesce(new.config,'{}'::jsonb);
  if cfg->>'type'<>'proof_of_edge_v2' then return new; end if;
  edge:=coalesce(new.metrics->'edge','{}'::jsonb); wf:=coalesce(new.metrics->'walk_forward','{}'::jsonb);
  insert into public.veto_proof_edge_latest(model_version,generated_at,horizon,sample_size,verdict,pass_rate,stable_regimes,weak_regimes,expectancy_bps,profit_factor,max_drawdown_bps,calibration_error,false_veto_rate,updated_at)
  values(new.model_version,new.end_ts,coalesce(cfg->>'horizon','unknown'),coalesce((cfg->>'sample_size')::integer,0),coalesce(wf->>'verdict','WATCH'),(wf->>'pass_rate')::numeric,coalesce((wf->>'stable_regimes')::integer,0),coalesce(array(select jsonb_array_elements_text(coalesce(wf->'weak_regimes','[]'::jsonb))),'{}'),(edge#>>'{enter,expectancy_bps}')::numeric,(edge->>'profit_factor')::numeric,(edge->>'max_drawdown_bps')::numeric,(edge->>'confidence_calibration_error')::numeric,(edge->>'false_veto_rate')::numeric,now())
  on conflict(model_version) do update set generated_at=excluded.generated_at,horizon=excluded.horizon,sample_size=excluded.sample_size,verdict=excluded.verdict,pass_rate=excluded.pass_rate,stable_regimes=excluded.stable_regimes,weak_regimes=excluded.weak_regimes,expectancy_bps=excluded.expectancy_bps,profit_factor=excluded.profit_factor,max_drawdown_bps=excluded.max_drawdown_bps,calibration_error=excluded.calibration_error,false_veto_rate=excluded.false_veto_rate,updated_at=excluded.updated_at;
  return new;
end $$;
drop trigger if exists trg_veto_proof_edge_readmodel on veto.backtest_runs;
create trigger trg_veto_proof_edge_readmodel after insert or update on veto.backtest_runs for each row execute function veto.sync_proof_edge_readmodel();
