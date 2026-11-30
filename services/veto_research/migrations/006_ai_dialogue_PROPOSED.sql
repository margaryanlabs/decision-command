-- PROPOSED ONLY. Dedicated Genesis QA, review numbering and retention before release.
begin;
create table genesis.ai_dialogue_turns(
 actor uuid not null, conversation_id uuid not null, request_id uuid not null,
 reservation_id uuid not null default gen_random_uuid(),
 ordinal integer not null check(ordinal between 1 and 20),
 symbol text not null check(symbol in ('BTCUSDT','ETHUSDT','SOLUSDT')),
 locale text not null check(locale in ('ru','en')),
 question text not null check(char_length(question) between 3 and 1600),
 include_previous boolean not null,
 state text not null default 'pending' check(state in ('pending','complete','failed')),
 reply jsonb,
 created_at timestamptz not null default clock_timestamp(),
 primary key(actor,conversation_id,request_id),
 unique(actor,conversation_id,ordinal),
 check((state='complete' and reply is not null and jsonb_typeof(reply)='object'
   and octet_length(reply::text)<=524288) or (state in ('pending','failed') and reply is null))
);
alter table genesis.ai_dialogue_turns enable row level security;
alter table genesis.ai_dialogue_turns force row level security;
revoke all on genesis.ai_dialogue_turns from public;
grant select,delete on genesis.ai_dialogue_turns to veto_research_api;
grant insert(actor,conversation_id,request_id,ordinal,symbol,locale,question,include_previous)
 on genesis.ai_dialogue_turns to veto_research_api;
grant update(state,reply) on genesis.ai_dialogue_turns to veto_research_api;
create policy ai_dialogue_read on genesis.ai_dialogue_turns for select to veto_research_api
 using(actor::text=current_setting('genesis.actor',true));
create policy ai_dialogue_insert on genesis.ai_dialogue_turns for insert to veto_research_api
 with check(actor::text=current_setting('genesis.actor',true) and state='pending');
create policy ai_dialogue_finish on genesis.ai_dialogue_turns for update to veto_research_api
 using(actor::text=current_setting('genesis.actor',true) and state='pending')
 with check(actor::text=current_setting('genesis.actor',true) and state in ('complete','failed'));
create policy ai_dialogue_delete on genesis.ai_dialogue_turns for delete to veto_research_api
 using(actor::text=current_setting('genesis.actor',true));
commit;
