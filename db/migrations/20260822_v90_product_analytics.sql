create schema if not exists private;

create table if not exists private.product_events (
  id bigint generated always as identity primary key,
  received_at timestamptz not null default now(),
  event_name text not null,
  event_timestamp timestamptz not null,
  session_id text not null,
  path text not null,
  referrer text,
  properties jsonb not null default '{}'::jsonb,
  source text not null default 'web',
  user_id uuid,
  user_agent text,
  ip_hash text,
  constraint product_events_event_name_check check (char_length(event_name) between 1 and 80),
  constraint product_events_session_id_check check (char_length(session_id) between 8 and 160),
  constraint product_events_path_check check (char_length(path) between 1 and 512),
  constraint product_events_properties_object_check check (jsonb_typeof(properties) = 'object')
);

create index if not exists product_events_received_at_idx on private.product_events (received_at desc);
create index if not exists product_events_event_name_received_idx on private.product_events (event_name, received_at desc);
create index if not exists product_events_session_received_idx on private.product_events (session_id, received_at desc);
create index if not exists product_events_user_received_idx on private.product_events (user_id, received_at desc) where user_id is not null;

alter table private.product_events enable row level security;

revoke all on table private.product_events from anon, authenticated;
revoke all on sequence private.product_events_id_seq from anon, authenticated;

comment on table private.product_events is 'Server-ingested product analytics events. Not exposed to browser roles.';
comment on column private.product_events.ip_hash is 'Optional one-way hash for coarse abuse/rate diagnostics; never store raw IP.';

create or replace view private.product_funnel_daily
with (security_invoker = true)
as
select
  date_trunc('day', received_at) as day,
  count(*) filter (where event_name = 'page_view' and path = '/') as home_views,
  count(*) filter (where event_name in ('view_why_veto','view_pricing','view_faq')) as buyer_proof_views,
  count(*) filter (where event_name = 'signup_start') as signup_starts,
  count(*) filter (where event_name = 'signup_complete') as signup_completes,
  count(*) filter (where event_name = 'policy_complete') as policy_completes,
  count(*) filter (where event_name = 'first_decision_start') as first_decision_starts,
  count(distinct session_id) as sessions
from private.product_events
group by 1;

revoke all on private.product_funnel_daily from anon, authenticated;
