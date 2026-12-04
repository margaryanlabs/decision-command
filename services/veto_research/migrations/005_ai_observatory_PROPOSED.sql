-- PROPOSED ONLY. Dedicated Genesis DB; after 002 and 004. Review parallel migration numbering.
begin;
create table genesis.ai_worker_heartbeat(
 component text primary key check(component='genesis_research'),
 source_commit text not null check(source_commit~'^[0-9a-f]{40}$'),
 heartbeat_at timestamptz not null
);
alter table genesis.ai_worker_heartbeat enable row level security;
revoke all on genesis.ai_worker_heartbeat from public;
grant select on genesis.ai_worker_heartbeat to veto_research_api,veto_research_worker;
grant insert,update on genesis.ai_worker_heartbeat to veto_research_worker;
create policy ai_heartbeat_read on genesis.ai_worker_heartbeat for select to veto_research_api using(true);
create policy ai_heartbeat_worker on genesis.ai_worker_heartbeat to veto_research_worker using(true) with check(true);
-- Include failure/reservation metadata in common operational counts, not private records.
grant select(elapsed_ms) on genesis.market_observations to veto_research_api;
create policy ai_observatory_slots on genesis.market_observations for select to veto_research_api
 using(state in ('reserved','failed'));
create table genesis.ai_agent_usage(
 actor uuid not null, day date not null, requests bigint not null check(requests>0),
 planner_attempts bigint not null check(planner_attempts>=0 and planner_attempts<=requests),
 primary key(actor,day)
);
alter table genesis.ai_agent_usage enable row level security;
revoke all on genesis.ai_agent_usage from public;
grant select,insert on genesis.ai_agent_usage to veto_research_api;
grant update(requests,planner_attempts) on genesis.ai_agent_usage to veto_research_api;
create policy ai_usage_owner on genesis.ai_agent_usage to veto_research_api
 using(actor::text=current_setting('genesis.actor',true))
 with check(actor::text=current_setting('genesis.actor',true));
commit;
