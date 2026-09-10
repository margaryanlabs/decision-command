create or replace view veto.live_execution_readiness as
with fund_state as (
  select
    count(distinct fund_id) filter (where active) as active_funds,
    count(*) filter (where active) as active_accounts,
    max(observed_at) filter (where active) as latest_account_observation
  from veto.fund_accounts
)
select
  now() as observed_at,
  b.mode as bot_mode,
  b.kill_switch as bot_kill_switch,
  b.live_execution_enabled,
  b.live_transport_available,
  b.trading_adapter_count,
  b.live_arm_expires_at,
  e.mode as execution_mode,
  e.kill_switch as execution_kill_switch,
  f.active_funds,
  f.active_accounts,
  f.latest_account_observation,
  false as live_execution_engine_installed,
  (
    b.mode = 'GUARDED_LIVE'
    and not b.kill_switch
    and b.live_execution_enabled
    and b.live_transport_available
    and b.trading_adapter_count > 0
    and b.live_arm_expires_at > now()
    and not e.kill_switch
    and f.active_funds = 1
    and f.active_accounts > 0
    and f.latest_account_observation > now() - interval '120 seconds'
  ) as control_plane_ready,
  false as ready_for_live_orders,
  array_remove(array[
    case when b.mode <> 'GUARDED_LIVE' then 'BOT_MODE_NOT_GUARDED_LIVE' end,
    case when b.kill_switch then 'BOT_KILL_SWITCH_ENGAGED' end,
    case when not b.live_execution_enabled then 'SERVER_LIVE_FLAG_DISABLED' end,
    case when not b.live_transport_available then 'LIVE_TRANSPORT_UNAVAILABLE' end,
    case when b.trading_adapter_count <= 0 then 'NO_TRADING_ADAPTER' end,
    case when b.live_arm_expires_at is null or b.live_arm_expires_at <= now() then 'LIVE_SESSION_NOT_ARMED' end,
    case when e.kill_switch then 'EXECUTION_KILL_SWITCH_ENGAGED' end,
    case when f.active_funds <> 1 then 'EXACTLY_ONE_ACTIVE_FUND_REQUIRED' end,
    case when f.active_accounts <= 0 then 'ACTIVE_ACCOUNT_REQUIRED' end,
    case when f.latest_account_observation is null or f.latest_account_observation <= now() - interval '120 seconds' then 'ACCOUNT_OBSERVATION_STALE_OR_MISSING' end,
    'LIVE_EXECUTION_ENGINE_NOT_INSTALLED'
  ]::text[], null) as blockers
from veto.bot_control_state b
cross join veto.execution_control_state e
cross join fund_state f
where b.singleton = true and e.singleton = true;

revoke all on veto.live_execution_readiness from public;

do $grant_live_readiness$
begin
  if exists (select 1 from pg_roles where rolname = 'veto_intelligence_runtime') then
    grant select on veto.live_execution_readiness to veto_intelligence_runtime;
  end if;
end
$grant_live_readiness$;