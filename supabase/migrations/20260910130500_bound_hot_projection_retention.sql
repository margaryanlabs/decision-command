create or replace function veto.enforce_hot_projection_retention()
returns void
language plpgsql
security definer
set search_path = pg_catalog, veto
as $function$
begin
  -- Scoring workers can reach this gate concurrently immediately after a restart.
  -- Only one transaction may perform retention; peers return without waiting.
  if not pg_try_advisory_xact_lock(hashtext('veto.enforce_hot_projection_retention')) then
    return;
  end if;

  -- Bound each maintenance pass so retention can never turn a live scoring write
  -- into an unbounded delete. Subsequent hourly passes continue draining old rows.
  delete from veto.feature_snapshots
   where id in (
     select id
       from veto.feature_snapshots
      where event_ts < now() - interval '7 days'
      limit 5000
   );

  delete from veto.market_safety_scores
   where id in (
     select id
       from veto.market_safety_scores
      where event_ts < now() - interval '30 days'
      limit 5000
   );
end
$function$;

revoke all on function veto.enforce_hot_projection_retention() from public, anon, authenticated;
grant execute on function veto.enforce_hot_projection_retention() to veto_intelligence_runtime;
