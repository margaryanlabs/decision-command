-- Recovered user workspace / read-only connections / cloud decision memory contract.
-- This layer existed in the historical Supabase backend but was missing from the repo migration chain.

create table if not exists public.veto_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  trading_style text check (trading_style is null or trading_style in ('SCALPER','INTRADAY','SWING','POSITION')),
  risk_preset text not null default 'BALANCED' check (risk_preset in ('CONSERVATIVE','BALANCED','ACTIVE')),
  focus_area text,
  preferred_playbook_id text,
  onboarding_completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.veto_user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  locale text not null default 'en',
  risk_rules jsonb not null default '[]'::jsonb,
  ui_preferences jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.veto_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  venue text not null check (venue in ('hyperliquid','binance','bybit','okx')),
  connection_mode text not null default 'READ_ONLY' check (connection_mode = 'READ_ONLY'),
  public_identifier text,
  credential_ref text,
  status text not null default 'DISCONNECTED',
  last_verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id, venue)
);

alter table public.veto_profiles enable row level security;
alter table public.veto_user_settings enable row level security;
alter table public.veto_connections enable row level security;

drop policy if exists "profiles_owner_select" on public.veto_profiles;
create policy "profiles_owner_select" on public.veto_profiles for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "profiles_owner_insert" on public.veto_profiles;
create policy "profiles_owner_insert" on public.veto_profiles for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "profiles_owner_update" on public.veto_profiles;
create policy "profiles_owner_update" on public.veto_profiles for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "profiles_owner_delete" on public.veto_profiles;
create policy "profiles_owner_delete" on public.veto_profiles for delete to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "settings_owner_select" on public.veto_user_settings;
create policy "settings_owner_select" on public.veto_user_settings for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "settings_owner_insert" on public.veto_user_settings;
create policy "settings_owner_insert" on public.veto_user_settings for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "settings_owner_update" on public.veto_user_settings;
create policy "settings_owner_update" on public.veto_user_settings for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "settings_owner_delete" on public.veto_user_settings;
create policy "settings_owner_delete" on public.veto_user_settings for delete to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "connections_owner_select" on public.veto_connections;
create policy "connections_owner_select" on public.veto_connections for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "connections_owner_insert" on public.veto_connections;
create policy "connections_owner_insert" on public.veto_connections for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "connections_owner_update" on public.veto_connections;
create policy "connections_owner_update" on public.veto_connections for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "connections_owner_delete" on public.veto_connections;
create policy "connections_owner_delete" on public.veto_connections for delete to authenticated using ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.veto_profiles to authenticated;
grant select, insert, update, delete on public.veto_user_settings to authenticated;
grant select, insert, update, delete on public.veto_connections to authenticated;

create table if not exists public.veto_decision_memory (
  user_id uuid not null references auth.users(id) on delete cascade,
  decision_id text not null,
  created_at timestamptz not null,
  symbol text not null,
  side text not null check (side in ('LONG','SHORT')),
  verdict text not null check (verdict in ('PASS','REVIEW','VETO')),
  decision_score numeric,
  planned_notional_usd numeric,
  planned_risk_usd numeric,
  primary_venue text,
  backup_venue text,
  route_score numeric,
  reasons jsonb not null default '[]'::jsonb,
  evidence jsonb not null default '[]'::jsonb,
  executed_at timestamptz,
  closed_at timestamptz,
  realized_pnl_usd numeric,
  fees_usd numeric,
  funding_usd numeric,
  outcome text not null default 'OPEN' check (outcome in ('WIN','LOSS','FLAT','OPEN','UNKNOWN')),
  updated_at timestamptz not null default now(),
  primary key (user_id, decision_id)
);

alter table public.veto_decision_memory enable row level security;

drop policy if exists veto_decision_memory_select_own on public.veto_decision_memory;
drop policy if exists veto_decision_memory_insert_own on public.veto_decision_memory;
drop policy if exists veto_decision_memory_update_own on public.veto_decision_memory;
drop policy if exists veto_decision_memory_delete_own on public.veto_decision_memory;
create policy veto_decision_memory_select_own on public.veto_decision_memory for select to authenticated using (user_id = (select auth.uid()));
create policy veto_decision_memory_insert_own on public.veto_decision_memory for insert to authenticated with check (user_id = (select auth.uid()));
create policy veto_decision_memory_update_own on public.veto_decision_memory for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy veto_decision_memory_delete_own on public.veto_decision_memory for delete to authenticated using (user_id = (select auth.uid()));
grant select, insert, update, delete on public.veto_decision_memory to authenticated;
create index if not exists veto_decision_memory_user_created_idx on public.veto_decision_memory(user_id, created_at desc);
create index if not exists champion_switch_cases_comparison_session_idx on veto.champion_switch_cases(comparison_session_id);
create index if not exists research_candidates_parent_version_idx on veto.research_candidates(parent_version);
create index if not exists research_champion_state_switch_case_idx on veto.research_champion_state(switch_case_id);
