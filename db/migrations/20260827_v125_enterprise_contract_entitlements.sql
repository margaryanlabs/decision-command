-- V125: Enterprise contract, SLA and entitlement storage.
-- Commercial contract scope is explicit. Live execution remains separately gated.

create table if not exists veto.enterprise_contracts (
  contract_id uuid primary key default gen_random_uuid(),
  workspace_id uuid references veto.pilot_workspaces(workspace_id) on delete set null,
  organization_name text not null,
  status text not null default 'DRAFT' check(status in ('DRAFT','PENDING_SIGNATURE','ACTIVE','SUSPENDED','ENDED')),
  annual_price_usd numeric not null check(annual_price_usd >= 0),
  currency text not null default 'USD',
  starts_at timestamptz,
  ends_at timestamptz,
  renewal_mode text not null default 'MANUAL' check(renewal_mode in ('MANUAL','AUTO_RENEW_NOTICE')),
  signed_at timestamptz,
  security_review_passed_at timestamptz,
  data_rights_verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists enterprise_contracts_one_open_per_workspace_idx
  on veto.enterprise_contracts(workspace_id)
  where workspace_id is not null and status in ('DRAFT','PENDING_SIGNATURE','ACTIVE','SUSPENDED');

create table if not exists veto.enterprise_entitlements (
  contract_id uuid primary key references veto.enterprise_contracts(contract_id) on delete cascade,
  contract_state text not null,
  allowed_modules jsonb not null default '[]'::jsonb,
  max_users integer not null check(max_users > 0),
  max_accounts integer not null check(max_accounts > 0),
  max_assets integer not null check(max_assets > 0),
  api_requests_per_minute integer not null check(api_requests_per_minute > 0),
  live_execution_allowed boolean not null default false check(live_execution_allowed=false),
  audit_rights boolean not null default false,
  support_tier text not null,
  sla jsonb not null,
  reasons jsonb not null default '[]'::jsonb,
  methodology_version text not null default 'enterprise-contract-v1',
  computed_at timestamptz not null default now()
);

create table if not exists veto.enterprise_usage_snapshots (
  snapshot_id uuid primary key default gen_random_uuid(),
  contract_id uuid not null references veto.enterprise_contracts(contract_id) on delete cascade,
  observed_at timestamptz not null default now(),
  active_users integer not null default 0,
  active_accounts integer not null default 0,
  active_assets integer not null default 0,
  api_requests_last_minute integer not null default 0,
  entitlement_breaches jsonb not null default '[]'::jsonb
);

create index if not exists enterprise_usage_contract_time_idx
  on veto.enterprise_usage_snapshots(contract_id,observed_at desc);

alter table veto.enterprise_contracts enable row level security;
alter table veto.enterprise_entitlements enable row level security;
alter table veto.enterprise_usage_snapshots enable row level security;
revoke all on veto.enterprise_contracts from anon,authenticated;
revoke all on veto.enterprise_entitlements from anon,authenticated;
revoke all on veto.enterprise_usage_snapshots from anon,authenticated;

create or replace function public.veto_current_enterprise_contract()
returns jsonb
language sql
security definer
set search_path=public,veto
as $$
  select jsonb_build_object(
    'contract_id',c.contract_id,
    'organization_name',c.organization_name,
    'status',c.status,
    'annual_price_usd',c.annual_price_usd,
    'starts_at',c.starts_at,
    'ends_at',c.ends_at,
    'renewal_mode',c.renewal_mode,
    'signed_at',c.signed_at,
    'entitlements',case when e.contract_id is null then null else jsonb_build_object(
      'contract_state',e.contract_state,
      'allowed_modules',e.allowed_modules,
      'max_users',e.max_users,
      'max_accounts',e.max_accounts,
      'max_assets',e.max_assets,
      'api_requests_per_minute',e.api_requests_per_minute,
      'live_execution_allowed',false,
      'audit_rights',e.audit_rights,
      'support_tier',e.support_tier,
      'sla',e.sla,
      'reasons',e.reasons,
      'computed_at',e.computed_at
    ) end
  )
  from veto.pilot_workspace_members m
  join veto.enterprise_contracts c on c.workspace_id=m.workspace_id
  left join veto.enterprise_entitlements e on e.contract_id=c.contract_id
  where m.user_id=auth.uid() and c.status in ('DRAFT','PENDING_SIGNATURE','ACTIVE','SUSPENDED')
  order by c.created_at desc limit 1;
$$;

revoke all on function public.veto_current_enterprise_contract() from public,anon;
grant execute on function public.veto_current_enterprise_contract() to authenticated;

comment on table veto.enterprise_entitlements is
  'Contract-derived access bounds. live_execution_allowed is hard-false; execution requires a separate agreement and control plane.';
