-- PROPOSED ONLY. Apply on dedicated Genesis DB after observation and Sentinel migrations.
begin;
grant select(symbol,observed_ms,artifact_id,evidence_id,raw_sha256,finished_at,state)
 on genesis.market_observations to veto_research_api;
create policy market_observation_api_completed on genesis.market_observations
 for select to veto_research_api using(state='complete' and finished_at<=clock_timestamp());
-- No API writes or actor-specific data grants added. Object read credentials
-- must be separately reviewed; never hand a broad worker write credential to API.
commit;
