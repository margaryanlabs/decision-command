-- V135: Operator review surface for remediation recommendations.

create or replace function public.veto_operator_remediation_recommendations(p_contract_id uuid default null)
returns jsonb
language plpgsql
security definer
set search_path=public,veto
as $$
declare caller uuid:=auth.uid(); allowed boolean; payload jsonb;
begin
  select exists(select 1 from veto.enterprise_operator_users u where u.user_id=caller and u.enabled=true and u.disabled_at is null) into allowed;
  if caller is null or not allowed then raise exception 'operator access required'; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'recommendation_id',r.recommendation_id,'contract_id',r.contract_id,'case_id',r.case_id,'generated_at',r.generated_at,
    'playbook_id',r.playbook_id,'severity',r.severity,'title',r.title,'recommended_actions',r.recommended_actions,
    'evidence_required',r.evidence_required,'stop_conditions',r.stop_conditions,'confidence',r.confidence,
    'source_snapshot',r.source_snapshot,'review_state',r.review_state,'reviewed_at',r.reviewed_at,'review_note',r.review_note
  ) order by case r.review_state when 'PROPOSED' then 0 else 1 end,r.generated_at desc),'[]'::jsonb) into payload
  from veto.enterprise_remediation_recommendations r
  where p_contract_id is null or r.contract_id=p_contract_id;
  return payload;
end;
$$;

create or replace function public.veto_operator_review_remediation(p_recommendation_id uuid,p_action text,p_note text default null)
returns jsonb
language plpgsql
security definer
set search_path=public,veto
as $$
declare caller uuid:=auth.uid(); allowed boolean; new_state text;
begin
  select exists(select 1 from veto.enterprise_operator_users u where u.user_id=caller and u.enabled=true and u.disabled_at is null) into allowed;
  if caller is null or not allowed then raise exception 'operator access required'; end if;
  if p_action not in ('ACCEPT','REJECT') then raise exception 'invalid action'; end if;
  new_state:=case when p_action='ACCEPT' then 'ACCEPTED' else 'REJECTED' end;
  update veto.enterprise_remediation_recommendations
     set review_state=new_state,reviewed_by=caller,reviewed_at=now(),review_note=p_note
   where recommendation_id=p_recommendation_id and review_state='PROPOSED';
  if not found then raise exception 'recommendation not found or already reviewed'; end if;
  return jsonb_build_object('recommendation_id',p_recommendation_id,'review_state',new_state);
end;
$$;

revoke all on function public.veto_operator_remediation_recommendations(uuid) from public,anon;
revoke all on function public.veto_operator_review_remediation(uuid,text,text) from public,anon;
grant execute on function public.veto_operator_remediation_recommendations(uuid) to authenticated;
grant execute on function public.veto_operator_review_remediation(uuid,text,text) to authenticated;
