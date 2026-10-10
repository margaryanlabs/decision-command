-- Financial Frontier Scientific Governance 016
-- Secure account-to-account *metadata* review requests and append-only reviewer
-- responses. NOT independent scientific peer review, source authentication,
-- external identity verification or live trading approval.
-- No researcher-uploaded raw candles, API keys, exchange signatures or orders.
begin;

create table if not exists public.veto_frontier_review_requests (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  reviewer_user_id uuid not null references auth.users(id) on delete cascade,
  receipt_id uuid not null references public.veto_frontier_review_receipts(id) on delete cascade,
  receipt_sha256 text not null check (receipt_sha256 ~ '^[a-f0-9]{64}$'),
  created_at timestamptz not null default now(),
  scope text not null default 'RECEIPT_METADATA_ONLY'
    check (scope = 'RECEIPT_METADATA_ONLY'),
  reviewer_identity_verified boolean not null default false
    check (reviewer_identity_verified = false),
  scientific_validation boolean not null default false
    check (scientific_validation = false),
  trading_authorized boolean not null default false
    check (trading_authorized = false),
  check (owner_user_id <> reviewer_user_id),
  unique(receipt_id, reviewer_user_id)
);

create index if not exists veto_frontier_requests_reviewer_time_idx
  on public.veto_frontier_review_requests(reviewer_user_id,created_at desc);
create index if not exists veto_frontier_requests_owner_time_idx
  on public.veto_frontier_review_requests(owner_user_id,created_at desc);

alter table public.veto_frontier_review_requests enable row level security;
alter table public.veto_frontier_review_requests force row level security;

drop policy if exists frontier_review_requests_participant_select
  on public.veto_frontier_review_requests;
create policy frontier_review_requests_participant_select
  on public.veto_frontier_review_requests for select to authenticated
  using (
    owner_user_id = (select auth.uid())
    or reviewer_user_id = (select auth.uid())
  );

drop policy if exists frontier_review_requests_owner_insert
  on public.veto_frontier_review_requests;
create policy frontier_review_requests_owner_insert
  on public.veto_frontier_review_requests for insert to authenticated
  with check (
    owner_user_id = (select auth.uid())
    and reviewer_user_id <> owner_user_id
    and (select auth.uid()) is not null
    and scope = 'RECEIPT_METADATA_ONLY'
    and reviewer_identity_verified = false
    and scientific_validation = false
    and trading_authorized = false
    and exists (
      select 1 from public.veto_frontier_review_receipts as receipt
      where receipt.id = veto_frontier_review_requests.receipt_id
        and receipt.owner_user_id = (select auth.uid())
        and receipt.receipt_sha256 = veto_frontier_review_requests.receipt_sha256
    )
  );

revoke all on public.veto_frontier_review_requests from public, anon, authenticated;
grant select on public.veto_frontier_review_requests to authenticated;
grant insert(receipt_id,receipt_sha256,reviewer_user_id)
  on public.veto_frontier_review_requests to authenticated;

comment on table public.veto_frontier_review_requests is
  'Opt-in owner→named-account metadata-only review invitation. Account difference is NOT independently verified reviewer independence. Private to participants.';

create table if not exists public.veto_frontier_review_responses (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.veto_frontier_review_requests(id) on delete cascade,
  reviewer_user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  disposition text not null check (disposition in (
    'DECLINED',
    'INSUFFICIENT_EVIDENCE',
    'METHOD_LIMITATIONS_NOTED',
    'METADATA_READ_UNVERIFIED'
  )),
  review_note text not null default '' check (char_length(review_note) between 0 and 1200),
  status text not null default 'ACCOUNT_SUBMITTED_OPINION_UNVERIFIED'
    check (status = 'ACCOUNT_SUBMITTED_OPINION_UNVERIFIED'),
  independently_verified boolean not null default false
    check (independently_verified = false),
  source_authenticated boolean not null default false
    check (source_authenticated = false),
  trading_authorized boolean not null default false
    check (trading_authorized = false),
  unique(request_id, reviewer_user_id)
);

create index if not exists veto_frontier_responses_reviewer_time_idx
  on public.veto_frontier_review_responses(reviewer_user_id,created_at desc);

alter table public.veto_frontier_review_responses enable row level security;
alter table public.veto_frontier_review_responses force row level security;

drop policy if exists frontier_review_responses_participant_select
  on public.veto_frontier_review_responses;
create policy frontier_review_responses_participant_select
  on public.veto_frontier_review_responses for select to authenticated
  using (
    exists (
      select 1 from public.veto_frontier_review_requests as request
      where request.id = veto_frontier_review_responses.request_id
        and (
          request.owner_user_id = (select auth.uid())
          or request.reviewer_user_id = (select auth.uid())
        )
    )
  );

drop policy if exists frontier_review_responses_reviewer_insert
  on public.veto_frontier_review_responses;
create policy frontier_review_responses_reviewer_insert
  on public.veto_frontier_review_responses for insert to authenticated
  with check (
    reviewer_user_id = (select auth.uid())
    and (select auth.uid()) is not null
    and status = 'ACCOUNT_SUBMITTED_OPINION_UNVERIFIED'
    and independently_verified = false
    and source_authenticated = false
    and trading_authorized = false
    and exists (
      select 1 from public.veto_frontier_review_requests as request
      where request.id = veto_frontier_review_responses.request_id
        and request.reviewer_user_id = (select auth.uid())
        and request.owner_user_id <> (select auth.uid())
    )
  );

revoke all on public.veto_frontier_review_responses from public, anon, authenticated;
grant select on public.veto_frontier_review_responses to authenticated;
grant insert(request_id,disposition,review_note)
  on public.veto_frontier_review_responses to authenticated;

comment on table public.veto_frontier_review_responses is
  'Append-only named account observations about self-submitted mathematical receipt metadata. NOT independent blind peer review, validated science or trading approval.';

commit;
