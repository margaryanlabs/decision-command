-- Synthetic isolation and reservation guard. Run only on disposable local Genesis.
\set ON_ERROR_STOP on
do $$
begin
 if current_database()<>'veto_ai_g1_qa' or inet_server_addr() is not null then
  raise exception 'local disposable QA database required';
 end if;
end $$;
begin;
set local role veto_research_api;
select set_config('genesis.actor','11111111-1111-4111-8111-111111111111',true);
insert into genesis.ai_dialogue_turns(actor,conversation_id,request_id,ordinal,symbol,locale,question,include_previous)
 values ('11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',1,'BTCUSDT','en','market price',false);
do $$
begin
 if (select count(*) from genesis.ai_dialogue_turns)<>1 then raise exception 'A cannot read own turn'; end if;
 begin
  update genesis.ai_dialogue_turns set question='changed';
  raise exception 'API rewrote original question';
 exception when insufficient_privilege then null; end;
 begin
  insert into genesis.ai_dialogue_turns(actor,conversation_id,request_id,ordinal,symbol,locale,question,include_previous)
  values ('22222222-2222-4222-8222-222222222222','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  'cccccccc-cccc-4ccc-8ccc-cccccccccccc',1,'BTCUSDT','en','market price',false);
  raise exception 'A inserted B data';
 exception when insufficient_privilege then null; end;
 begin
  insert into genesis.ai_dialogue_turns(actor,conversation_id,request_id,ordinal,symbol,locale,question,include_previous)
  values ('11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  'cccccccc-cccc-4ccc-8ccc-cccccccccccc',1,'BTCUSDT','en','market price',false);
  raise exception 'duplicate ordinal accepted';
 exception when unique_violation then null; end;
end $$;
select set_config('genesis.actor','22222222-2222-4222-8222-222222222222',true);
do $$
declare changed integer;
begin
 if exists(select 1 from genesis.ai_dialogue_turns) then raise exception 'cross-actor dialogue leak'; end if;
 update genesis.ai_dialogue_turns set state='failed';
 get diagnostics changed=row_count;
 if changed<>0 then raise exception 'cross-actor update'; end if;
 delete from genesis.ai_dialogue_turns;
 get diagnostics changed=row_count;
 if changed<>0 then raise exception 'cross-actor delete'; end if;
end $$;
-- A second actor may use the same client-generated IDs without collision.
insert into genesis.ai_dialogue_turns(actor,conversation_id,request_id,ordinal,symbol,locale,question,include_previous)
 values ('22222222-2222-4222-8222-222222222222','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',1,'ETHUSDT','ru','market price',false);
do $$
begin
 if (select count(*) from genesis.ai_dialogue_turns)<>1 or not exists(select 1 from genesis.ai_dialogue_turns where symbol='ETHUSDT') then
  raise exception 'B cannot read own isolated turn';
 end if;
end $$;
select set_config('genesis.actor','11111111-1111-4111-8111-111111111111',true);
do $$
declare old_reservation uuid; new_reservation uuid; changed integer;
begin
 select reservation_id into strict old_reservation from genesis.ai_dialogue_turns;
 delete from genesis.ai_dialogue_turns;
 insert into genesis.ai_dialogue_turns(actor,conversation_id,request_id,ordinal,symbol,locale,question,include_previous)
 values ('11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',1,'BTCUSDT','en','market price',false)
 returning reservation_id into new_reservation;
 if old_reservation=new_reservation then raise exception 'reservation reused'; end if;
 update genesis.ai_dialogue_turns set state='failed' where reservation_id=old_reservation and state='pending';
 get diagnostics changed=row_count;
 if changed<>0 then raise exception 'old reservation finalized new request'; end if;
 begin
  update genesis.ai_dialogue_turns set state='complete',reply=null where reservation_id=new_reservation;
  raise exception 'complete reply missing accepted';
 exception when check_violation then null; end;
 update genesis.ai_dialogue_turns set state='complete',reply='{"fixture":true}'::jsonb where reservation_id=new_reservation;
 get diagnostics changed=row_count;
 if changed<>1 then raise exception 'completion failed'; end if;
 update genesis.ai_dialogue_turns set state='failed',reply=null where reservation_id=new_reservation;
 get diagnostics changed=row_count;
 if changed<>0 then raise exception 'terminal reply rewritten'; end if;
end $$;
select set_config('genesis.actor','',true);
do $$
begin
 if exists(select 1 from genesis.ai_dialogue_turns) then raise exception 'unscoped read'; end if;
end $$;
reset role;
set local role veto_research_worker;
do $$
begin
 begin
  perform 1 from genesis.ai_dialogue_turns;
  raise exception 'worker gained private dialogue access';
 exception when insufficient_privilege then null; end;
end $$;
reset role;
rollback;
select 'PASS: dialogue owner isolation and reservation generation' as result;
