begin;

alter table public.veto_decision_memory
  drop constraint if exists veto_decision_memory_similarity_methodology_version_check;

alter table public.veto_decision_memory
  add constraint veto_decision_memory_similarity_methodology_version_check
  check (similarity_methodology_version in (
    'regime-similarity-v2',
    'admission-replay-similarity-v1'
  ));

comment on constraint veto_decision_memory_similarity_methodology_version_check
  on public.veto_decision_memory is
  'Decision Memory may use canonical regime-probability similarity or the descriptive admission-replay projection. Both remain non-authoritative.';

commit;
