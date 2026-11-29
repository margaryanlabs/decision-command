-- Synthetic isolation probe. Only on new local database veto_ai_g1_qa.
-- Executed by the disposable cluster runner; transaction rolled back.
\set ON_ERROR_STOP on
do $$
begin
 if current_database()<>'veto_ai_g1_qa' or inet_server_addr() is not null then
   raise exception 'local disposable QA database required';
 end if;
end $$;
begin;
set local role veto_research_worker;
insert into genesis.market_observations(symbol,observed_ms,source_commit)
 values ('BTCUSDT',1800000000000,repeat('a',40));
update genesis.market_observations set state='complete',finished_at=clock_timestamp(),
 artifact_id=repeat('b',64),evidence_id=repeat('c',64),raw_sha256=repeat('d',64),elapsed_ms=1
 where symbol='BTCUSDT' and observed_ms=1800000000000;
insert into genesis.ai_sentinel_anchors(symbol,observed_ms,evidence_id,close_price)
 values ('BTCUSDT',1800000000000,repeat('c',64),100);
insert into genesis.ai_worker_heartbeat(component,source_commit,heartbeat_at)
 values ('genesis_research',repeat('a',40),clock_timestamp());
reset role;

set local role veto_research_api;
select set_config('genesis.actor','11111111-1111-4111-8111-111111111111',true);
insert into genesis.ai_sentinel_watches(actor,request_key,symbol,direction,confirmation,invalidation,hours,
 anchor_evidence_id,anchor_ms,created_ms,expires_ms,last_observed_ms,last_evidence_id,last_close)
 values ('11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
 'BTCUSDT','UP',110,90,2,repeat('c',64),1800000000000,1800000000100,
 1800007200000,1800000000000,repeat('c',64),100);
insert into genesis.ai_agent_usage(actor,day,requests,planner_attempts)
 values ('11111111-1111-4111-8111-111111111111',current_date,1,0);
do $$
begin
 if (select count(*) from genesis.ai_sentinel_watches)<>1 then raise exception 'A cannot read own watch'; end if;
 if (select count(*) from genesis.ai_agent_usage)<>1 then raise exception 'A cannot read own usage'; end if;
 if (select count(symbol) from genesis.market_observations where state='complete')<>1 then raise exception 'common read failed'; end if;
 if (select count(*) from genesis.ai_worker_heartbeat)<>1 then raise exception 'heartbeat read failed'; end if;
 begin
   update genesis.ai_sentinel_watches set state='CONFIRMED';
   raise exception 'API illegally confirmed a watch';
 exception when insufficient_privilege then null; end;
 begin
   update genesis.market_observations set elapsed_ms=2;
   raise exception 'API illegally mutated observation';
 exception when insufficient_privilege then null; end;
 begin
   insert into genesis.ai_sentinel_watches(actor,request_key,symbol,direction,confirmation,invalidation,hours,
   anchor_evidence_id,anchor_ms,created_ms,expires_ms,last_observed_ms,last_evidence_id,last_close)
   values ('11111111-1111-4111-8111-111111111111','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
   'BTCUSDT','UP',110,90,2,repeat('e',64),1800000000000,1800000000100,
   1800007200000,1800000000000,repeat('e',64),100);
   raise exception 'API accepted mismatched anchor evidence';
 exception when foreign_key_violation or insufficient_privilege then null; end;
 begin
   insert into genesis.ai_sentinel_watches(actor,request_key,symbol,direction,confirmation,invalidation,hours,
   anchor_evidence_id,anchor_ms,created_ms,expires_ms,last_observed_ms,last_evidence_id,last_close)
   values ('11111111-1111-4111-8111-111111111111','cccccccc-cccc-4ccc-8ccc-cccccccccccc',
   'BTCUSDT','UP',110,90,2,repeat('c',64),1800000000000,1800000000100,
   1800007200000,1800000000000,repeat('c',64),101);
   raise exception 'API accepted mismatched anchor price';
 exception when insufficient_privilege then null; end;
end $$;

select set_config('genesis.actor','22222222-2222-4222-8222-222222222222',true);
do $$
declare changed integer;
begin
 if exists(select 1 from genesis.ai_sentinel_watches) then raise exception 'cross-actor watch leak'; end if;
 if exists(select 1 from genesis.ai_agent_usage) then raise exception 'cross-actor usage leak'; end if;
 update genesis.ai_sentinel_watches set state='CANCELLED';
 get diagnostics changed=row_count;
 if changed<>0 then raise exception 'cross-actor cancel'; end if;
 begin
   insert into genesis.ai_agent_usage(actor,day,requests,planner_attempts)
   values ('11111111-1111-4111-8111-111111111111',current_date+1,1,0);
   raise exception 'cross-actor usage insert';
 exception when insufficient_privilege then null; end;
end $$;
select set_config('genesis.actor','11111111-1111-4111-8111-111111111111',true);
update genesis.ai_sentinel_watches set state='CANCELLED';
reset role;
set local role veto_research_worker;
do $$
declare changed integer;
begin
 update genesis.ai_sentinel_watches set state='CONFIRMED' where state='CANCELLED';
 get diagnostics changed=row_count;
 if changed<>0 then raise exception 'terminal watch rewritten'; end if;
 begin
   perform 1 from genesis.ai_agent_usage;
   raise exception 'worker gained access to private usage';
 exception when insufficient_privilege then null; end;
end $$;
reset role;
rollback;
select 'PASS: isolated RLS and evidence foreign-key checks' as result;
