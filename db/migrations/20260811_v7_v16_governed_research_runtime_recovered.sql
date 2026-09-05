-- Recovered V7-V16 governed research/runtime contract from the historical VETO backend.

create table if not exists veto.research_candidates (
  version text primary key,
  parent_version text not null references veto.model_versions(version) on update cascade on delete restrict,
  thesis text not null,
  params jsonb not null default '{}'::jsonb,
  source_features text[] not null default '{}',
  evidence_n integer not null default 0 check (evidence_n >= 0),
  gross_edge_bps double precision,
  net_edge_bps double precision,
  q_value double precision check (q_value is null or (q_value >= 0 and q_value <= 1)),
  status text not null check (status in ('RESEARCH_HOLD','RESEARCH_ELIGIBLE','REJECTED','SHADOW_APPROVED')),
  reasons jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table veto.research_candidates enable row level security;
revoke all on table veto.research_candidates from anon, authenticated;
grant select, insert, update, delete on table veto.research_candidates to service_role;
create or replace view public.veto_research_candidates_latest with (security_invoker=true) as
select version,parent_version,thesis,source_features,evidence_n,gross_edge_bps,net_edge_bps,q_value,status,reasons,updated_at from veto.research_candidates;
revoke all on public.veto_research_candidates_latest from anon, authenticated;
grant select on public.veto_research_candidates_latest to authenticated;
comment on table veto.research_candidates is 'Bounded adaptive research proposals only. No automatic shadow activation or production promotion.';

revoke all on public.veto_research_candidates_latest from anon, authenticated;
drop view if exists public.veto_research_candidates_latest;
create table if not exists public.veto_research_candidate_projection (
  version text primary key,parent_version text not null,thesis text not null,source_features text[] not null default '{}',
  evidence_n integer not null default 0,gross_edge_bps double precision,net_edge_bps double precision,q_value double precision,
  status text not null,reasons jsonb not null default '[]'::jsonb,updated_at timestamptz not null default now()
);
alter table public.veto_research_candidate_projection enable row level security;
drop policy if exists "authenticated can read research candidate projection" on public.veto_research_candidate_projection;
create policy "authenticated can read research candidate projection" on public.veto_research_candidate_projection for select to authenticated using (true);
revoke insert, update, delete on public.veto_research_candidate_projection from anon, authenticated;
grant select on public.veto_research_candidate_projection to authenticated;
grant select, insert, update, delete on public.veto_research_candidate_projection to service_role;
comment on table public.veto_research_candidate_projection is 'Safe read-only projection of adaptive research proposals; model params remain private in veto schema.';
drop policy if exists "public can read research candidate projection" on public.veto_research_candidate_projection;
create policy "public can read research candidate projection" on public.veto_research_candidate_projection for select to anon, authenticated using (true);
grant select on public.veto_research_candidate_projection to anon, authenticated;

create table if not exists veto.shadow_enrollments (
  id uuid primary key default gen_random_uuid(),shadow_version text not null unique,research_version text not null unique,parent_version text not null,
  params_snapshot jsonb not null,source_features text[] not null default '{}',evidence_snapshot jsonb not null default '{}'::jsonb,
  approved_by text not null,approved_at timestamptz not null default now(),status text not null default 'ENROLLED_SHADOW' check (status in ('ENROLLED_SHADOW','PAUSED','RETIRED')),
  created_at timestamptz not null default now()
);
create table if not exists veto.model_governance_audit (
  id bigserial primary key,event_type text not null,model_version text not null,parent_version text,actor text not null,payload jsonb not null default '{}'::jsonb,created_at timestamptz not null default now()
);
alter table veto.shadow_enrollments enable row level security;
alter table veto.model_governance_audit enable row level security;
revoke all on veto.shadow_enrollments from anon, authenticated;
revoke all on veto.model_governance_audit from anon, authenticated;
create or replace function veto.enroll_research_candidate(p_research_version text, p_actor text)
returns text language plpgsql security invoker set search_path = veto, public as $$
declare c veto.research_candidates%rowtype; v_shadow text;
begin
  select * into c from veto.research_candidates where version = p_research_version for update;
  if not found then raise exception 'Research candidate not found'; end if;
  if c.status <> 'RESEARCH_ELIGIBLE' then raise exception 'Candidate is not RESEARCH_ELIGIBLE'; end if;
  if coalesce(trim(p_actor),'') = '' then raise exception 'Actor is required'; end if;
  v_shadow := replace(c.version, 'research-', 'shadow-');
  insert into veto.shadow_enrollments(shadow_version,research_version,parent_version,params_snapshot,source_features,evidence_snapshot,approved_by)
  values(v_shadow,c.version,c.parent_version,c.params,c.source_features,jsonb_build_object('evidence_n',c.evidence_n,'gross_edge_bps',c.gross_edge_bps,'net_edge_bps',c.net_edge_bps,'q_value',c.q_value,'thesis',c.thesis),p_actor);
  insert into veto.model_governance_audit(event_type,model_version,parent_version,actor,payload)
  values('RESEARCH_TO_SHADOW_ENROLLMENT',v_shadow,c.parent_version,p_actor,jsonb_build_object('research_version',c.version,'status','ENROLLED_SHADOW'));
  update veto.research_candidates set status='ENROLLED_SHADOW', updated_at=now() where version=c.version;
  return v_shadow;
end; $$;
revoke all on function veto.enroll_research_candidate(text,text) from public, anon, authenticated;

create or replace view public.veto_shadow_enrollments_latest as
select shadow_version,research_version,parent_version,approved_by,approved_at,status,source_features,
(evidence_snapshot->>'evidence_n')::int as evidence_n,(evidence_snapshot->>'net_edge_bps')::numeric as net_edge_bps,(evidence_snapshot->>'q_value')::numeric as q_value
from veto.shadow_enrollments order by approved_at desc;
grant select on public.veto_shadow_enrollments_latest to anon, authenticated;

alter table veto.shadow_enrollments add column if not exists observation_budget integer not null default 50000 check (observation_budget between 1000 and 500000);
alter table veto.shadow_enrollments add column if not exists expires_at timestamptz not null default (now()+interval '30 days');
alter table veto.shadow_enrollments add column if not exists paused_reason text;
create or replace function veto.set_shadow_status(p_shadow_version text, p_status text, p_actor text, p_reason text default null)
returns void language plpgsql security invoker set search_path=veto,public as $$
begin
  if p_status not in ('ENROLLED_SHADOW','PAUSED','RETIRED') then raise exception 'Invalid shadow status'; end if;
  if coalesce(trim(p_actor),'')='' then raise exception 'Actor required'; end if;
  update veto.shadow_enrollments set status=p_status,paused_reason=case when p_status='PAUSED' then p_reason else null end where shadow_version=p_shadow_version;
  if not found then raise exception 'Shadow version not found'; end if;
  insert into veto.model_governance_audit(event_type,model_version,actor,payload) values('SHADOW_STATUS_CHANGE',p_shadow_version,p_actor,jsonb_build_object('status',p_status,'reason',p_reason));
end; $$;
revoke all on function veto.set_shadow_status(text,text,text,text) from public,anon,authenticated;
create or replace view public.veto_shadow_enrollments_latest as
select e.shadow_version,e.research_version,e.parent_version,e.approved_by,e.approved_at,e.status,e.source_features,
(e.evidence_snapshot->>'evidence_n')::int as evidence_n,(e.evidence_snapshot->>'net_edge_bps')::numeric as net_edge_bps,(e.evidence_snapshot->>'q_value')::numeric as q_value,
e.observation_budget,e.expires_at,e.paused_reason,coalesce((select count(*) from veto.signal_observations s where s.model_version=e.shadow_version),0)::bigint as observations_used
from veto.shadow_enrollments e order by e.approved_at desc;
grant select on public.veto_shadow_enrollments_latest to anon,authenticated;

create or replace function veto.enroll_research_candidate(p_research_version text, p_actor text)
returns text language plpgsql security invoker set search_path = veto, public as $$
declare c veto.research_candidates%rowtype; v_shadow text; v_active integer;
begin
  select count(*) into v_active from veto.shadow_enrollments where status='ENROLLED_SHADOW' and expires_at>now();
  if v_active >= 5 then raise exception 'Maximum of 5 active enrolled shadows reached'; end if;
  select * into c from veto.research_candidates where version = p_research_version for update;
  if not found then raise exception 'Research candidate not found'; end if;
  if c.status <> 'RESEARCH_ELIGIBLE' then raise exception 'Candidate is not RESEARCH_ELIGIBLE'; end if;
  if coalesce(trim(p_actor),'') = '' then raise exception 'Actor is required'; end if;
  v_shadow := replace(c.version, 'research-', 'shadow-');
  insert into veto.shadow_enrollments(shadow_version,research_version,parent_version,params_snapshot,source_features,evidence_snapshot,approved_by)
  values(v_shadow,c.version,c.parent_version,c.params,c.source_features,jsonb_build_object('evidence_n',c.evidence_n,'gross_edge_bps',c.gross_edge_bps,'net_edge_bps',c.net_edge_bps,'q_value',c.q_value,'thesis',c.thesis),p_actor);
  insert into veto.model_governance_audit(event_type,model_version,parent_version,actor,payload)
  values('RESEARCH_TO_SHADOW_ENROLLMENT',v_shadow,c.parent_version,p_actor,jsonb_build_object('research_version',c.version,'status','ENROLLED_SHADOW'));
  update veto.research_candidates set status='ENROLLED_SHADOW', updated_at=now() where version=c.version;
  return v_shadow;
end; $$;
revoke all on function veto.enroll_research_candidate(text,text) from public,anon,authenticated;

create table if not exists veto.shadow_review_packs (
 shadow_version text primary key,generated_at timestamptz not null default now(),status text not null,
 recommendation text not null check (recommendation in ('HOLD_REVIEW','EXTEND_REVIEW','RETIRE_REVIEW','PROMOTION_REVIEW')),
 observations integer not null default 0,mean_oos_edge_bps numeric,hit_rate numeric,wilson_low numeric,walk_forward_edge_bps numeric,walk_forward_hit_rate numeric,
 median_mfe_bps numeric,median_mae_bps numeric,decay_status text,stable_regimes integer not null default 0,reasons jsonb not null default '[]'::jsonb
);
alter table veto.shadow_review_packs enable row level security; revoke all on veto.shadow_review_packs from anon,authenticated;
create or replace view public.veto_shadow_review_packs_latest as select shadow_version,generated_at,status,recommendation,observations,mean_oos_edge_bps,hit_rate,wilson_low,walk_forward_edge_bps,walk_forward_hit_rate,median_mfe_bps,median_mae_bps,decay_status,stable_regimes,reasons from veto.shadow_review_packs order by generated_at desc;
grant select on public.veto_shadow_review_packs_latest to anon,authenticated;

create table if not exists veto.promotion_reviews (
 id uuid primary key default gen_random_uuid(),shadow_version text not null references veto.shadow_enrollments(shadow_version),review_pack_snapshot jsonb not null,
 status text not null default 'OPEN' check (status in ('OPEN','APPROVED_FOR_CHALLENGER_COMPARISON','REJECTED')),opened_by text not null,opened_at timestamptz not null default now(),
 decided_by text,decided_at timestamptz,rollback_plan text,decision_note text,unique(shadow_version,status)
);
alter table veto.promotion_reviews enable row level security; revoke all on veto.promotion_reviews from anon,authenticated;
create or replace function veto.open_promotion_review(p_shadow_version text,p_actor text) returns uuid language plpgsql security invoker set search_path=veto,public as $$
declare p veto.shadow_review_packs%rowtype; v_id uuid;
begin
 if coalesce(trim(p_actor),'')='' then raise exception 'Actor required'; end if;
 select * into p from veto.shadow_review_packs where shadow_version=p_shadow_version;
 if not found then raise exception 'Review pack not found'; end if;
 if p.recommendation <> 'PROMOTION_REVIEW' then raise exception 'Shadow is not eligible for promotion review'; end if;
 insert into veto.promotion_reviews(shadow_version,review_pack_snapshot,opened_by) values(p_shadow_version,to_jsonb(p),p_actor) returning id into v_id;
 insert into veto.model_governance_audit(event_type,model_version,actor,payload) values('PROMOTION_REVIEW_OPENED',p_shadow_version,p_actor,jsonb_build_object('review_id',v_id));
 return v_id;
end; $$;
revoke all on function veto.open_promotion_review(text,text) from public,anon,authenticated;
create or replace function veto.decide_promotion_review(p_review_id uuid,p_decision text,p_actor text,p_rollback_plan text default null,p_note text default null) returns void language plpgsql security invoker set search_path=veto,public as $$
declare r veto.promotion_reviews%rowtype; v_status text;
begin
 if p_decision not in ('APPROVE','REJECT') then raise exception 'Decision must be APPROVE or REJECT'; end if;
 if coalesce(trim(p_actor),'')='' then raise exception 'Actor required'; end if;
 select * into r from veto.promotion_reviews where id=p_review_id for update;
 if not found then raise exception 'Promotion review not found'; end if;
 if r.status <> 'OPEN' then raise exception 'Promotion review already decided'; end if;
 if p_decision='APPROVE' and coalesce(trim(p_rollback_plan),'')='' then raise exception 'Rollback plan required for approval'; end if;
 v_status:=case when p_decision='APPROVE' then 'APPROVED_FOR_CHALLENGER_COMPARISON' else 'REJECTED' end;
 update veto.promotion_reviews set status=v_status,decided_by=p_actor,decided_at=now(),rollback_plan=p_rollback_plan,decision_note=p_note where id=p_review_id;
 insert into veto.model_governance_audit(event_type,model_version,actor,payload) values('PROMOTION_REVIEW_DECIDED',r.shadow_version,p_actor,jsonb_build_object('review_id',p_review_id,'status',v_status,'note',p_note));
end; $$;
revoke all on function veto.decide_promotion_review(uuid,text,text,text,text) from public,anon,authenticated;
create or replace view public.veto_promotion_reviews_latest as
select id,shadow_version,status,opened_by,opened_at,decided_by,decided_at,decision_note,(review_pack_snapshot->>'observations')::int as observations,(review_pack_snapshot->>'mean_oos_edge_bps')::numeric as mean_oos_edge_bps,(review_pack_snapshot->>'hit_rate')::numeric as hit_rate,(review_pack_snapshot->>'wilson_low')::numeric as wilson_low,(review_pack_snapshot->>'walk_forward_edge_bps')::numeric as walk_forward_edge_bps,(review_pack_snapshot->>'stable_regimes')::int as stable_regimes from veto.promotion_reviews order by opened_at desc;
grant select on public.veto_promotion_reviews_latest to anon,authenticated;

create table if not exists veto.comparison_sessions (
 id uuid primary key default gen_random_uuid(),promotion_review_id uuid not null unique references veto.promotion_reviews(id),champion_version text not null,challenger_version text not null,
 opened_by text not null,opened_at timestamptz not null default now(),starts_at timestamptz not null default now(),ends_at timestamptz not null,
 minimum_pairs integer not null default 300 check (minimum_pairs between 100 and 5000),locked_horizons text[] not null default array['30s','5m'],
 status text not null default 'RUNNING' check (status in ('RUNNING','READY_FOR_REVIEW','INSUFFICIENT','CANCELLED')),cancellation_reason text
);
create table if not exists veto.comparison_results (
 session_id uuid not null references veto.comparison_sessions(id) on delete cascade,horizon text not null,computed_at timestamptz not null default now(),matched_pairs integer not null default 0,
 champion_mean_edge_bps numeric,challenger_mean_edge_bps numeric,paired_advantage_bps numeric,challenger_pair_win_rate numeric,status text not null,reasons jsonb not null default '[]'::jsonb,
 primary key(session_id,horizon)
);
alter table veto.comparison_sessions enable row level security; alter table veto.comparison_results enable row level security; revoke all on veto.comparison_sessions from anon,authenticated; revoke all on veto.comparison_results from anon,authenticated;
create or replace function veto.open_locked_comparison(p_review_id uuid,p_champion_version text,p_actor text,p_duration_hours integer default 168) returns uuid language plpgsql security invoker set search_path=veto,public as $$
declare r veto.promotion_reviews%rowtype; v_id uuid;
begin
 if coalesce(trim(p_actor),'')='' then raise exception 'Actor required'; end if;
 if p_duration_hours < 24 or p_duration_hours > 720 then raise exception 'Duration must be 24..720 hours'; end if;
 select * into r from veto.promotion_reviews where id=p_review_id for update;
 if not found then raise exception 'Promotion review not found'; end if;
 if r.status <> 'APPROVED_FOR_CHALLENGER_COMPARISON' then raise exception 'Review is not approved for challenger comparison'; end if;
 if coalesce(trim(r.rollback_plan),'')='' then raise exception 'Approved review has no rollback plan'; end if;
 insert into veto.comparison_sessions(promotion_review_id,champion_version,challenger_version,opened_by,ends_at) values(p_review_id,p_champion_version,r.shadow_version,p_actor,now()+make_interval(hours=>p_duration_hours)) returning id into v_id;
 insert into veto.model_governance_audit(event_type,model_version,parent_version,actor,payload) values('LOCKED_COMPARISON_OPENED',r.shadow_version,p_champion_version,p_actor,jsonb_build_object('session_id',v_id,'duration_hours',p_duration_hours)); return v_id;
end; $$;
revoke all on function veto.open_locked_comparison(uuid,text,text,integer) from public,anon,authenticated;
create or replace view public.veto_comparison_sessions_latest as
select s.id,s.champion_version,s.challenger_version,s.opened_by,s.opened_at,s.starts_at,s.ends_at,s.minimum_pairs,s.locked_horizons,s.status,s.cancellation_reason,
coalesce(jsonb_agg(jsonb_build_object('horizon',r.horizon,'matched_pairs',r.matched_pairs,'champion_mean_edge_bps',r.champion_mean_edge_bps,'challenger_mean_edge_bps',r.challenger_mean_edge_bps,'paired_advantage_bps',r.paired_advantage_bps,'challenger_pair_win_rate',r.challenger_pair_win_rate,'status',r.status,'reasons',r.reasons)) filter (where r.horizon is not null),'[]'::jsonb) as results
from veto.comparison_sessions s left join veto.comparison_results r on r.session_id=s.id group by s.id order by s.opened_at desc;
grant select on public.veto_comparison_sessions_latest to anon,authenticated;

create table if not exists veto.champion_switch_cases (
 id uuid primary key default gen_random_uuid(),comparison_session_id uuid not null references veto.comparison_sessions(id),previous_champion_version text not null,proposed_champion_version text not null,rollback_target_version text not null,
 locked_evidence jsonb not null,status text not null default 'PENDING_CANARY' check (status in ('PENDING_CANARY','CANARY_RUNNING','READY_TO_SWITCH','SWITCHED','ROLLED_BACK','REJECTED')),
 opened_by text not null,opened_at timestamptz not null default now(),canary_started_at timestamptz,canary_ends_at timestamptz,canary_hours integer not null default 24 check (canary_hours between 6 and 168),
 cooldown_until timestamptz,decided_by text,decided_at timestamptz,decision_note text,rollback_reason text
);
alter table veto.champion_switch_cases enable row level security; revoke all on veto.champion_switch_cases from anon, authenticated;
create or replace function veto.open_champion_switch_case(p_session uuid,p_actor text,p_canary_hours int default 24) returns uuid language plpgsql security definer set search_path=veto,public as $$
declare s veto.comparison_sessions; cid uuid;
begin if coalesce(trim(p_actor),'')='' then raise exception 'actor required'; end if; if p_canary_hours < 6 or p_canary_hours > 168 then raise exception 'canary hours must be 6..168'; end if; select * into s from veto.comparison_sessions where id=p_session; if s.id is null then raise exception 'comparison session not found'; end if; if s.status <> 'READY_FOR_REVIEW' then raise exception 'comparison must be READY_FOR_REVIEW'; end if; insert into veto.champion_switch_cases(comparison_session_id,previous_champion_version,proposed_champion_version,rollback_target_version,locked_evidence,opened_by,canary_hours) values(s.id,s.champion_version,s.challenger_version,s.champion_version,jsonb_build_object('starts_at',s.starts_at,'ends_at',s.ends_at,'minimum_pairs',s.minimum_pairs,'locked_horizons',s.locked_horizons),trim(p_actor),p_canary_hours) returning id into cid; return cid; end $$;
create or replace function veto.start_champion_canary(p_case uuid,p_actor text) returns void language plpgsql security definer set search_path=veto,public as $$ begin if coalesce(trim(p_actor),'')='' then raise exception 'actor required'; end if; update veto.champion_switch_cases set status='CANARY_RUNNING',canary_started_at=now(),canary_ends_at=now()+make_interval(hours=>canary_hours),decided_by=trim(p_actor),decided_at=now() where id=p_case and status='PENDING_CANARY'; if not found then raise exception 'case not startable'; end if; end $$;
create or replace function veto.decide_champion_switch(p_case uuid,p_actor text,p_action text,p_note text default null) returns void language plpgsql security definer set search_path=veto,public as $$
declare c veto.champion_switch_cases;
begin if coalesce(trim(p_actor),'')='' then raise exception 'actor required'; end if; select * into c from veto.champion_switch_cases where id=p_case for update; if c.id is null then raise exception 'case not found'; end if; if p_action='READY' then if c.status<>'CANARY_RUNNING' or now()<c.canary_ends_at then raise exception 'canary not complete'; end if; update veto.champion_switch_cases set status='READY_TO_SWITCH',decided_by=trim(p_actor),decided_at=now(),decision_note=p_note,cooldown_until=now()+interval '24 hours' where id=p_case; elsif p_action='REJECT' then update veto.champion_switch_cases set status='REJECTED',decided_by=trim(p_actor),decided_at=now(),decision_note=p_note where id=p_case and status in ('PENDING_CANARY','CANARY_RUNNING','READY_TO_SWITCH'); else raise exception 'unsupported action'; end if; end $$;
revoke all on function veto.open_champion_switch_case(uuid,text,int) from public,anon,authenticated; revoke all on function veto.start_champion_canary(uuid,text) from public,anon,authenticated; revoke all on function veto.decide_champion_switch(uuid,text,text,text) from public,anon,authenticated;
create table if not exists public.veto_champion_switch_latest (id uuid primary key,previous_champion_version text not null,proposed_champion_version text not null,status text not null,opened_by text not null,opened_at timestamptz not null,canary_started_at timestamptz,canary_ends_at timestamptz,cooldown_until timestamptz,decision_note text);
alter table public.veto_champion_switch_latest enable row level security; grant select on public.veto_champion_switch_latest to anon, authenticated; drop policy if exists veto_champion_switch_read on public.veto_champion_switch_latest; create policy veto_champion_switch_read on public.veto_champion_switch_latest for select to anon,authenticated using(true);
create or replace function veto.sync_champion_switch_projection() returns trigger language plpgsql security definer set search_path=veto,public as $$ begin insert into public.veto_champion_switch_latest(id,previous_champion_version,proposed_champion_version,status,opened_by,opened_at,canary_started_at,canary_ends_at,cooldown_until,decision_note) values(new.id,new.previous_champion_version,new.proposed_champion_version,new.status,new.opened_by,new.opened_at,new.canary_started_at,new.canary_ends_at,new.cooldown_until,new.decision_note) on conflict(id) do update set previous_champion_version=excluded.previous_champion_version,proposed_champion_version=excluded.proposed_champion_version,status=excluded.status,opened_by=excluded.opened_by,opened_at=excluded.opened_at,canary_started_at=excluded.canary_started_at,canary_ends_at=excluded.canary_ends_at,cooldown_until=excluded.cooldown_until,decision_note=excluded.decision_note; return new; end $$;
drop trigger if exists trg_veto_champion_switch_projection on veto.champion_switch_cases; create trigger trg_veto_champion_switch_projection after insert or update on veto.champion_switch_cases for each row execute function veto.sync_champion_switch_projection();

create table if not exists veto.research_champion_state (singleton boolean primary key default true check(singleton),champion_version text not null,previous_version text,switch_case_id uuid references veto.champion_switch_cases(id),designated_by text not null,designated_at timestamptz not null default now(),rollback_deadline timestamptz,status text not null default 'ACTIVE' check(status in ('ACTIVE','ROLLED_BACK')));
alter table veto.research_champion_state enable row level security; revoke all on veto.research_champion_state from anon,authenticated; insert into veto.research_champion_state(singleton,champion_version,designated_by) values(true,'tactical-v0.1','bootstrap') on conflict(singleton) do nothing;
create table if not exists veto.research_champion_audit (id bigserial primary key,action text not null,from_version text,to_version text not null,switch_case_id uuid,actor text not null,at timestamptz not null default now(),reason text);
alter table veto.research_champion_audit enable row level security; revoke all on veto.research_champion_audit from anon,authenticated;
create or replace function veto.designate_research_champion(p_case uuid,p_actor text,p_note text default null) returns text language plpgsql security definer set search_path=veto,public as $$
declare c veto.champion_switch_cases; cur veto.research_champion_state; target text;
begin if coalesce(trim(p_actor),'')='' then raise exception 'actor required'; end if; select * into c from veto.champion_switch_cases where id=p_case for update; if c.id is null then raise exception 'switch case not found'; end if; if c.status<>'READY_TO_SWITCH' then raise exception 'switch case not READY_TO_SWITCH'; end if; if c.cooldown_until is null or now()<c.cooldown_until then raise exception 'cooldown not complete'; end if; select * into cur from veto.research_champion_state where singleton=true for update; if cur.champion_version<>c.previous_champion_version then raise exception 'champion changed since locked case'; end if; target:=c.proposed_champion_version; update veto.research_champion_state set previous_version=cur.champion_version,champion_version=target,switch_case_id=c.id,designated_by=trim(p_actor),designated_at=now(),rollback_deadline=now()+interval '24 hours',status='ACTIVE' where singleton=true; update veto.champion_switch_cases set status='SWITCHED',decided_by=trim(p_actor),decided_at=now(),decision_note=coalesce(p_note,decision_note) where id=c.id; insert into veto.research_champion_audit(action,from_version,to_version,switch_case_id,actor,reason) values('DESIGNATE',cur.champion_version,target,c.id,trim(p_actor),p_note); return target; end $$;
create or replace function veto.rollback_research_champion(p_actor text,p_reason text) returns text language plpgsql security definer set search_path=veto,public as $$
declare cur veto.research_champion_state; target text;
begin if coalesce(trim(p_actor),'')='' then raise exception 'actor required'; end if; if coalesce(trim(p_reason),'')='' then raise exception 'rollback reason required'; end if; select * into cur from veto.research_champion_state where singleton=true for update; if cur.previous_version is null then raise exception 'no rollback target'; end if; if cur.rollback_deadline is not null and now()>cur.rollback_deadline then raise exception 'rollback window expired'; end if; target:=cur.previous_version; update veto.research_champion_state set champion_version=target,previous_version=null,designated_by=trim(p_actor),designated_at=now(),rollback_deadline=null,status='ROLLED_BACK' where singleton=true; if cur.switch_case_id is not null then update veto.champion_switch_cases set status='ROLLED_BACK',rollback_reason=trim(p_reason),decided_by=trim(p_actor),decided_at=now() where id=cur.switch_case_id; end if; insert into veto.research_champion_audit(action,from_version,to_version,switch_case_id,actor,reason) values('ROLLBACK',cur.champion_version,target,cur.switch_case_id,trim(p_actor),trim(p_reason)); return target; end $$;
revoke all on function veto.designate_research_champion(uuid,text,text) from public,anon,authenticated; revoke all on function veto.rollback_research_champion(text,text) from public,anon,authenticated;
create table if not exists public.veto_research_champion_latest (singleton boolean primary key,champion_version text not null,previous_version text,designated_by text not null,designated_at timestamptz not null,rollback_deadline timestamptz,status text not null);
alter table public.veto_research_champion_latest enable row level security; grant select on public.veto_research_champion_latest to anon,authenticated; drop policy if exists veto_research_champion_read on public.veto_research_champion_latest; create policy veto_research_champion_read on public.veto_research_champion_latest for select to anon,authenticated using(true);
create or replace function veto.sync_research_champion_projection() returns trigger language plpgsql security definer set search_path=veto,public as $$ begin insert into public.veto_research_champion_latest(singleton,champion_version,previous_version,designated_by,designated_at,rollback_deadline,status) values(new.singleton,new.champion_version,new.previous_version,new.designated_by,new.designated_at,new.rollback_deadline,new.status) on conflict(singleton) do update set champion_version=excluded.champion_version,previous_version=excluded.previous_version,designated_by=excluded.designated_by,designated_at=excluded.designated_at,rollback_deadline=excluded.rollback_deadline,status=excluded.status; return new; end $$;
drop trigger if exists trg_veto_research_champion_projection on veto.research_champion_state; create trigger trg_veto_research_champion_projection after insert or update on veto.research_champion_state for each row execute function veto.sync_research_champion_projection(); update veto.research_champion_state set designated_at=designated_at where singleton=true;

create table if not exists veto.runtime_heartbeats (worker_id text primary key,started_at timestamptz not null,heartbeat_at timestamptz not null,symbols text[] not null default '{}',research_champion_version text,active_dynamic_shadows integer not null default 0,last_market_event_at timestamptz,last_signal_at timestamptz,status text not null default 'STARTING' check(status in ('STARTING','HEALTHY','DEGRADED','STOPPING')),detail text);
alter table veto.runtime_heartbeats enable row level security; revoke all on veto.runtime_heartbeats from anon,authenticated;
create table if not exists public.veto_runtime_health_latest (worker_id text primary key,heartbeat_at timestamptz not null,symbols text[] not null,research_champion_version text,active_dynamic_shadows integer not null,last_market_event_at timestamptz,last_signal_at timestamptz,status text not null,freshness_seconds integer,detail text);
alter table public.veto_runtime_health_latest enable row level security; grant select on public.veto_runtime_health_latest to anon,authenticated; drop policy if exists veto_runtime_health_read on public.veto_runtime_health_latest; create policy veto_runtime_health_read on public.veto_runtime_health_latest for select to anon,authenticated using(true);
create or replace function veto.sync_runtime_health_projection() returns trigger language plpgsql security definer set search_path=veto,public as $$ begin insert into public.veto_runtime_health_latest(worker_id,heartbeat_at,symbols,research_champion_version,active_dynamic_shadows,last_market_event_at,last_signal_at,status,freshness_seconds,detail) values(new.worker_id,new.heartbeat_at,new.symbols,new.research_champion_version,new.active_dynamic_shadows,new.last_market_event_at,new.last_signal_at,new.status,case when new.last_market_event_at is null then null else greatest(0,extract(epoch from (now()-new.last_market_event_at))::int) end,new.detail) on conflict(worker_id) do update set heartbeat_at=excluded.heartbeat_at,symbols=excluded.symbols,research_champion_version=excluded.research_champion_version,active_dynamic_shadows=excluded.active_dynamic_shadows,last_market_event_at=excluded.last_market_event_at,last_signal_at=excluded.last_signal_at,status=excluded.status,freshness_seconds=excluded.freshness_seconds,detail=excluded.detail; return new; end $$;
drop trigger if exists trg_veto_runtime_health_projection on veto.runtime_heartbeats; create trigger trg_veto_runtime_health_projection after insert or update on veto.runtime_heartbeats for each row execute function veto.sync_runtime_health_projection();

create table if not exists veto.worker_leases (lease_name text primary key,worker_id text not null,acquired_at timestamptz not null default now(),renewed_at timestamptz not null default now(),expires_at timestamptz not null);
alter table veto.worker_leases enable row level security; revoke all on veto.worker_leases from anon,authenticated;
create or replace function veto.acquire_worker_lease(p_lease text,p_worker text,p_ttl_seconds int default 45) returns boolean language plpgsql security definer set search_path=veto,public as $$ declare existing veto.worker_leases; begin if coalesce(trim(p_lease),'')='' or coalesce(trim(p_worker),'')='' then raise exception 'lease and worker required'; end if; if p_ttl_seconds<15 or p_ttl_seconds>300 then raise exception 'ttl must be 15..300 seconds'; end if; select * into existing from veto.worker_leases where lease_name=p_lease for update; if existing.lease_name is null then insert into veto.worker_leases(lease_name,worker_id,expires_at) values(p_lease,p_worker,now()+make_interval(secs=>p_ttl_seconds)); return true; end if; if existing.worker_id=p_worker or existing.expires_at<now() then update veto.worker_leases set worker_id=p_worker,renewed_at=now(),expires_at=now()+make_interval(secs=>p_ttl_seconds) where lease_name=p_lease; return true; end if; return false; end $$;
create or replace function veto.release_worker_lease(p_lease text,p_worker text) returns boolean language plpgsql security definer set search_path=veto,public as $$ begin delete from veto.worker_leases where lease_name=p_lease and worker_id=p_worker; return found; end $$;
revoke all on function veto.acquire_worker_lease(text,text,int) from public,anon,authenticated; revoke all on function veto.release_worker_lease(text,text) from public,anon,authenticated;
create or replace function veto.mark_stale_runtime_workers() returns integer language plpgsql security definer set search_path=veto,public as $$ declare n int; begin update veto.runtime_heartbeats set status='DEGRADED',detail='Heartbeat stale: worker presumed unavailable.' where heartbeat_at<now()-interval '45 seconds' and status not in ('DEGRADED','STOPPING'); get diagnostics n=row_count; return n; end $$;
revoke all on function veto.mark_stale_runtime_workers() from public,anon,authenticated;
