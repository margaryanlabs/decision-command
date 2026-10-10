-- VETO Financial Frontier Scientific Research OS / private receipt vault v015.
-- Non-destructive, private by user, append-only for browser roles.
-- This stores *only small, explicitly UNVERIFIED* mathematical review receipts;
-- no proprietary price rows, exchange API keys, raw CSV or bot authority.
-- Not an institutional peer review or independently signed research registry.
begin;

create table if not exists public.veto_frontier_review_receipts (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  protocol text not null default 'VETO-RESEARCH-REPRODUCTION-014-v1'
    check (protocol = 'VETO-RESEARCH-REPRODUCTION-014-v1'),
  receipt_sha256 text not null check (receipt_sha256 ~ '^[a-f0-9]{64}$'),
  discovery_file_sha256 text not null check (discovery_file_sha256 ~ '^[a-f0-9]{64}$'),
  replication_file_sha256 text not null check (replication_file_sha256 ~ '^[a-f0-9]{64}$'),
  claimed_data_category text not null check (
    claimed_data_category in ('SYNTHETIC','CLAIMED_PUBLIC_MARKET','UNVERIFIED_UPLOADED')
  ),
  frozen_model text not null check (
    frozen_model in ('EWMA_FAST_035','EWMA_SLOW_008','SMA30_ABS_RETURN')
  ),
  original_observations integer not null check (original_observations between 200 and 5000),
  confirmation_observations integer not null check (confirmation_observations between 200 and 5000),
  baseline_mae numeric(18,10) not null check (baseline_mae between 0 and 100000),
  frozen_mae numeric(18,10) not null check (frozen_mae between 0 and 100000),
  mae_improvement numeric(18,10) not null check (mae_improvement between -100000 and 100000),
  outcome text not null check (outcome in (
    'NO_IMPROVEMENT','UNSTABLE_IMPROVEMENT','EXPLORATORY_IMPROVEMENT_UNVERIFIED'
  )),
  known_attempts_claim integer not null check (known_attempts_claim between 3 and 150),
  local_calculation_checks integer not null default 7 check (local_calculation_checks = 7),
  unverified_external_claims integer not null default 4 check (unverified_external_claims = 4),
  review_status text not null default 'USER_SUBMITTED_MATH_REPRODUCED_UNVERIFIED'
    check (review_status = 'USER_SUBMITTED_MATH_REPRODUCED_UNVERIFIED'),
  source_authenticated boolean not null default false check (source_authenticated = false),
  independently_peer_reviewed boolean not null default false check (independently_peer_reviewed = false),
  trading_authorized boolean not null default false check (trading_authorized = false),
  auto_promotion_allowed boolean not null default false check (auto_promotion_allowed = false),
  unique(owner_user_id, receipt_sha256)
);

create index if not exists veto_frontier_review_receipts_owner_time_idx
  on public.veto_frontier_review_receipts (owner_user_id, created_at desc);

create index if not exists veto_frontier_review_receipts_owner_study_idx
  on public.veto_frontier_review_receipts (owner_user_id, discovery_file_sha256, created_at desc);

alter table public.veto_frontier_review_receipts enable row level security;
alter table public.veto_frontier_review_receipts force row level security;

drop policy if exists veto_frontier_receipts_owner_select
  on public.veto_frontier_review_receipts;
create policy veto_frontier_receipts_owner_select
  on public.veto_frontier_review_receipts
  for select to authenticated
  using (owner_user_id = (select auth.uid()));

drop policy if exists veto_frontier_receipts_owner_insert
  on public.veto_frontier_review_receipts;
create policy veto_frontier_receipts_owner_insert
  on public.veto_frontier_review_receipts
  for insert to authenticated
  with check (
    owner_user_id = (select auth.uid())
    and (select auth.uid()) is not null
    and review_status = 'USER_SUBMITTED_MATH_REPRODUCED_UNVERIFIED'
    and source_authenticated = false
    and independently_peer_reviewed = false
    and trading_authorized = false
    and auto_promotion_allowed = false
  );

-- No client UPDATE or DELETE privileges, triggers, public select or admin promotion.
revoke all on table public.veto_frontier_review_receipts from public, anon, authenticated;
grant select on table public.veto_frontier_review_receipts to authenticated;
grant insert (
  receipt_sha256,
  discovery_file_sha256,
  replication_file_sha256,
  claimed_data_category,
  frozen_model,
  original_observations,
  confirmation_observations,
  baseline_mae,
  frozen_mae,
  mae_improvement,
  outcome,
  known_attempts_claim
) on table public.veto_frontier_review_receipts to authenticated;

comment on table public.veto_frontier_review_receipts is
  'Private append-only browser-user research receipts, mathematically reproducible but NOT data-authenticated, independently reviewed or trading-authorized. Never treat as verified science.';

commit;
