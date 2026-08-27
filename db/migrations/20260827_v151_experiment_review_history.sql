-- V151: Operator-only immutable experiment review history.

create or replace function public.veto_operator_experiment_reviews(p_experiment_id uuid)
returns jsonb
language plpgsql
security definer
set search_path=public,veto
as $$
declare caller uuid:=auth.uid(); allowed boolean; payload jsonb;
begin
  select exists(
    select 1 from veto.enterprise_operator_users u
    where u.user_id=caller and u.enabled=true and u.disabled_at is null
  ) into allowed;
  if caller is null or not allowed then raise exception 'operator access required'; end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'review_id',r.review_id,
    'experiment_id',r.experiment_id,
    'decision',r.decision,
    'rationale',r.rationale,
    'evidence_snapshot',r.evidence_snapshot,
    'signed_by',r.signed_by,
    'signed_at',r.signed_at,
    'methodology_version',r.methodology_version
  ) order by r.signed_at desc),'[]'::jsonb)
  into payload
  from veto.remediation_experiment_reviews r
  where r.experiment_id=p_experiment_id;

  return payload;
end;
$$;

revoke all on function public.veto_operator_experiment_reviews(uuid) from public,anon;
grant execute on function public.veto_operator_experiment_reviews(uuid) to authenticated;

comment on function public.veto_operator_experiment_reviews(uuid) is
  'Operator-only append-only review history including frozen evidence snapshots. No mutation authority.';
