create schema if not exists veto;

alter table veto.protective_order_state
  add column if not exists session_id uuid references veto.execution_sessions(session_id) on delete cascade,
  add column if not exists covered_qty numeric not null default 0;

create index if not exists protective_order_state_session_idx
  on veto.protective_order_state(session_id,exchange,symbol);

create table if not exists veto.autopilot_worker_state (
  worker_key text primary key,
  session_id uuid references veto.execution_sessions(session_id) on delete set null,
  exchange text not null,
  mode text not null,
  status text not null check(status in ('STARTING','RECOVERING','RUNNING','HALTED','STOPPED')),
  bootstrap_ok boolean not null default false,
  bootstrap_detail text,
  last_heartbeat_at timestamptz,
  started_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table veto.autopilot_worker_state enable row level security;
revoke all on veto.autopilot_worker_state from anon, authenticated;

comment on table veto.autopilot_worker_state is 'Durable lifecycle state for the standalone VETO autopilot worker; execution remains fail-closed until restart bootstrap and reconciliation pass.';
