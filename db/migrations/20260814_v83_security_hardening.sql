-- V83: harden legacy SECURITY DEFINER functions after the V81/V82 expansion.
-- A fixed pg_catalog-first search path prevents object shadowing through a
-- writable schema.  Function execution remains restricted to existing grants.

alter function veto.sync_shadow_enrollment_readmodel()
  set search_path = pg_catalog, veto, public;
alter function veto.bump_shadow_observation_readmodel()
  set search_path = pg_catalog, veto, public;
alter function veto.sync_shadow_review_pack_readmodel()
  set search_path = pg_catalog, veto, public;
alter function veto.sync_promotion_review_readmodel()
  set search_path = pg_catalog, veto, public;
alter function veto.refresh_comparison_readmodel(uuid)
  set search_path = pg_catalog, veto, public;
alter function veto.sync_comparison_session_readmodel()
  set search_path = pg_catalog, veto, public;
alter function veto.sync_comparison_result_readmodel()
  set search_path = pg_catalog, veto, public;
alter function veto.capture_venue_health_transition()
  set search_path = pg_catalog, veto, public;
alter function veto.sync_venue_health_latest()
  set search_path = pg_catalog, veto, public;
alter function veto.sync_venue_health_rollup()
  set search_path = pg_catalog, veto, public;
alter function veto.capture_trade_admission_replay()
  set search_path = pg_catalog, veto, public;
alter function veto.sync_proof_edge_readmodel()
  set search_path = pg_catalog, veto, public;
alter function veto.sync_trade_admission_readmodel()
  set search_path = pg_catalog, veto, public;

alter function veto.sync_data_plane_readmodel()
  set search_path = pg_catalog, veto, public;
alter function veto.enforce_hot_projection_retention()
  set search_path = pg_catalog, veto;

revoke all on function veto.sync_shadow_enrollment_readmodel() from public;
revoke all on function veto.bump_shadow_observation_readmodel() from public;
revoke all on function veto.sync_shadow_review_pack_readmodel() from public;
revoke all on function veto.sync_promotion_review_readmodel() from public;
revoke all on function veto.refresh_comparison_readmodel(uuid) from public;
revoke all on function veto.sync_comparison_session_readmodel() from public;
revoke all on function veto.sync_comparison_result_readmodel() from public;
revoke all on function veto.capture_venue_health_transition() from public;
revoke all on function veto.sync_venue_health_latest() from public;
revoke all on function veto.sync_venue_health_rollup() from public;
revoke all on function veto.capture_trade_admission_replay() from public;
revoke all on function veto.sync_proof_edge_readmodel() from public;
revoke all on function veto.sync_trade_admission_readmodel() from public;
revoke all on function veto.sync_data_plane_readmodel() from public;
revoke all on function veto.enforce_hot_projection_retention() from public;

alter default privileges in schema veto revoke execute on functions from public;
