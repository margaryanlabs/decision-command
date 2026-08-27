-- V156: Owner-scoped Financial Intelligence Officer investigation workspace.
-- Exposes bounded, sanitized investigation state without granting browser access
-- to worker-owned evidence/assessment tables.

create or replace function public.veto_fio_investigation_workspace(p_mission_id uuid)
returns jsonb
language plpgsql
security definer
set search_path=public,veto
as $$
declare
  caller uuid:=auth.uid();
  m veto.intelligence_missions%rowtype;
  a veto.intelligence_assessments%rowtype;
  payload jsonb;
begin
  if caller is null then raise exception 'AUTHENTICATION_REQUIRED'; end if;

  select * into m
  from veto.intelligence_missions
  where mission_id=p_mission_id and user_id=caller;
  if not found then raise exception 'MISSION_NOT_FOUND_OR_NOT_OWNED'; end if;

  select * into a
  from veto.intelligence_assessments
  where mission_id=p_mission_id
  order by generated_at desc
  limit 1;

  select jsonb_build_object(
    'generated_at',now(),
    'mission',jsonb_build_object(
      'mission_id',m.mission_id,
      'target',m.target,
      'objective',m.objective,
      'horizon',m.horizon,
      'priority',m.priority,
      'status',m.status,
      'user_thesis',m.user_thesis,
      'created_at',m.created_at
    ),
    'assessment',case when a.assessment_id is null then null else jsonb_build_object(
      'assessment_id',a.assessment_id,
      'generated_at',a.generated_at,
      'overall_coverage',a.overall_coverage,
      'confidence',a.confidence,
      'warning_state',a.warning_state,
      'decision_impact',a.decision_impact,
      'fail_closed',a.fail_closed,
      'critical_findings',coalesce(a.critical_findings,'[]'::jsonb),
      'key_unknowns',coalesce(a.key_unknowns,'[]'::jsonb),
      'hypothesis_assessments',coalesce(a.hypothesis_assessments,'[]'::jsonb),
      'red_team_case',a.red_team_case,
      'model_version',a.model_version,
      'methodology_version',a.methodology_version
    ) end,
    'requirements',coalesce((
      select jsonb_agg(jsonb_build_object(
        'requirement_id',r.requirement_id,
        'question',r.question,
        'evidence_families',r.evidence_families,
        'materiality',r.materiality,
        'status',r.status,
        'collection_note',r.collection_note,
        'fresh_evidence_count',r.fresh_evidence_count,
        'observed_families',r.observed_families,
        'last_evaluated_at',r.last_evaluated_at
      ) order by r.materiality desc,r.created_at,r.requirement_id)
      from veto.intelligence_requirements r
      where r.mission_id=p_mission_id and r.status<>'RETIRED'
    ),'[]'::jsonb),
    'hypotheses',coalesce((
      select jsonb_agg(jsonb_build_object(
        'hypothesis_id',h.hypothesis_id,
        'statement',h.statement,
        'expected_if_true',h.expected_if_true,
        'expected_if_false',h.expected_if_false,
        'prior',h.prior,
        'status',h.status,
        'created_at',h.created_at
      ) order by h.created_at,h.hypothesis_id)
      from veto.intelligence_hypotheses h
      where h.mission_id=p_mission_id and h.retired_at is null
    ),'[]'::jsonb),
    'intelligence_leads',coalesce((
      select jsonb_agg(row_to_json(x)::jsonb order by x.severity desc,x.novelty desc,x.created_at desc)
      from (
        select l.lead_id,l.assessment_id,l.title,l.rationale,l.severity,l.novelty,
               l.evidence_ids,l.decision_impact,l.state,l.created_at,l.expires_at
        from veto.intelligence_leads l
        where l.mission_id=p_mission_id
        order by l.created_at desc
        limit 30
      ) x
    ),'[]'::jsonb),
    'red_team',case when a.assessment_id is null then null else (
      select jsonb_build_object(
        'red_team_id',r.red_team_id,
        'challenge',r.challenge,
        'strongest_counter_hypothesis',r.strongest_counter_hypothesis,
        'contradictory_evidence_ids',r.contradictory_evidence_ids,
        'disagreement_level',r.disagreement_level,
        'confidence',r.confidence,
        'created_at',r.created_at
      )
      from veto.red_team_assessments r
      where r.assessment_id=a.assessment_id
      order by r.created_at desc
      limit 1
    ) end,
    'unknown_unknown_leads',coalesce((
      select jsonb_agg(jsonb_build_object(
        'lead_id',u.lead_id,
        'mission_id',u.mission_id,
        'observed_at',u.observed_at,
        'score',u.score,
        'novelty',u.novelty,
        'severity',u.severity,
        'affected_features',u.affected_features,
        'affected_families',u.affected_families,
        'relationship_breaks',u.relationship_breaks,
        'reasons',u.reasons,
        'publishable',u.publishable,
        'state',u.state,
        'methodology_version',u.methodology_version
      ) order by u.observed_at desc)
      from (
        select * from veto.unknown_unknown_leads
        where upper(target)=upper(m.target)
        order by observed_at desc
        limit 20
      ) u
    ),'[]'::jsonb),
    'evidence_memory',coalesce((
      select jsonb_agg(jsonb_build_object(
        'evidence_id',e.evidence_id,
        'family',e.family,
        'claim',e.claim,
        'source',e.source,
        'source_reference',e.source_reference,
        'observed_at',e.observed_at,
        'known_at',e.known_at,
        'polarity',e.polarity,
        'confidence',e.confidence,
        'reliability',e.reliability,
        'half_life_seconds',e.half_life_seconds,
        'supports',coalesce(edges.supports,'[]'::jsonb),
        'contradicts',coalesce(edges.contradicts,'[]'::jsonb)
      ) order by e.observed_at desc)
      from (
        select * from veto.intelligence_evidence
        where mission_id=p_mission_id
        order by observed_at desc
        limit 40
      ) e
      left join lateral (
        select
          coalesce(jsonb_agg(x.hypothesis_id) filter(where x.relationship='SUPPORTS'),'[]'::jsonb) as supports,
          coalesce(jsonb_agg(x.hypothesis_id) filter(where x.relationship='CONTRADICTS'),'[]'::jsonb) as contradicts
        from veto.intelligence_evidence_edges x
        where x.evidence_id=e.evidence_id
      ) edges on true
    ),'[]'::jsonb),
    'access',jsonb_build_object(
      'owner_scoped',true,
      'raw_worker_tables_exposed',false,
      'evidence_memory_limit',40,
      'automatic_trade_authority',false
    )
  ) into payload;

  return payload;
end;
$$;

revoke all on function public.veto_fio_investigation_workspace(uuid) from public,anon;
grant execute on function public.veto_fio_investigation_workspace(uuid) to authenticated;

comment on function public.veto_fio_investigation_workspace(uuid) is
  'Owner-scoped, bounded FIO investigation surface: collection requirements, competing hypotheses, intelligence leads, red team, unknown-unknowns and recent evidence memory. Read-only; no trade authority.';
