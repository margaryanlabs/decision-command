-- PROPOSED ONLY: dedicated Genesis research database, after 002 market observations.
-- Resolve migration numbering with parallel Council work. No automatic application.
begin;
create table genesis.ai_sentinel_anchors (
 symbol text not null check(symbol in ('BTCUSDT','ETHUSDT','SOLUSDT')),
 observed_ms bigint not null check(observed_ms>=1000000000000 and observed_ms%3600000=0),
 evidence_id text not null check(evidence_id~'^[a-f0-9]{64}$'),
 close_price double precision not null check(close_price>0 and close_price<=1e12),
 primary key(symbol,observed_ms),
 unique(symbol,observed_ms,evidence_id),
 foreign key(symbol,observed_ms,evidence_id) references genesis.market_observations(symbol,observed_ms,evidence_id)
);
create table genesis.ai_sentinel_watches (
 id uuid primary key default gen_random_uuid(),
 actor uuid not null, request_key uuid not null,
 symbol text not null check(symbol in ('BTCUSDT','ETHUSDT','SOLUSDT')),
 direction text not null check(direction in ('UP','DOWN')),
 confirmation double precision not null check(confirmation>0 and confirmation<=1e12),
 invalidation double precision not null check(invalidation>0 and invalidation<=1e12),
 hours integer not null check(hours between 1 and 24),
 anchor_evidence_id text not null check(anchor_evidence_id~'^[a-f0-9]{64}$'),
 anchor_ms bigint not null, created_ms bigint not null, expires_ms bigint not null,
 state text not null default 'WATCHING' check(state in ('WATCHING','CONFIRMED','INVALIDATED','EXPIRED','DATA_GAP','CANCELLED')),
 last_observed_ms bigint not null,
 last_evidence_id text not null check(last_evidence_id~'^[a-f0-9]{64}$'),
 last_close double precision not null check(last_close>0 and last_close<=1e12),
 unique(actor,request_key),
 foreign key(symbol,anchor_ms,anchor_evidence_id) references genesis.ai_sentinel_anchors(symbol,observed_ms,evidence_id),
 foreign key(symbol,last_observed_ms,last_evidence_id) references genesis.ai_sentinel_anchors(symbol,observed_ms,evidence_id),
 check(anchor_ms<=created_ms and created_ms<anchor_ms+3600000),
 check(expires_ms=anchor_ms+hours::bigint*3600000),
 check(last_observed_ms>=anchor_ms and last_observed_ms%3600000=0),
 check((direction='UP' and confirmation>invalidation) or (direction='DOWN' and confirmation<invalidation))
);
create index ai_sentinel_owner_idx on genesis.ai_sentinel_watches(actor,created_ms desc);
create index ai_sentinel_pending_idx on genesis.ai_sentinel_watches(symbol,last_observed_ms,created_ms) where state='WATCHING';
alter table genesis.ai_sentinel_anchors enable row level security;
alter table genesis.ai_sentinel_watches enable row level security;
revoke all on genesis.ai_sentinel_anchors,genesis.ai_sentinel_watches from public;
grant select on genesis.ai_sentinel_anchors to veto_research_api,veto_research_worker;
grant insert on genesis.ai_sentinel_anchors to veto_research_worker;
grant select on genesis.ai_sentinel_watches to veto_research_api,veto_research_worker;
grant insert(actor,request_key,symbol,direction,confirmation,invalidation,hours,anchor_evidence_id,anchor_ms,created_ms,expires_ms,last_observed_ms,last_evidence_id,last_close)
 on genesis.ai_sentinel_watches to veto_research_api;
grant update(state) on genesis.ai_sentinel_watches to veto_research_api;
grant update(state,last_observed_ms,last_evidence_id,last_close) on genesis.ai_sentinel_watches to veto_research_worker;
create policy ai_sentinel_anchor_api on genesis.ai_sentinel_anchors for select to veto_research_api using(true);
create policy ai_sentinel_anchor_worker on genesis.ai_sentinel_anchors to veto_research_worker using(true) with check(true);
create policy ai_sentinel_owner_read on genesis.ai_sentinel_watches for select to veto_research_api
 using(actor::text=current_setting('genesis.actor',true));
create policy ai_sentinel_owner_insert on genesis.ai_sentinel_watches for insert to veto_research_api
 with check(actor::text=current_setting('genesis.actor',true) and state='WATCHING' and last_observed_ms=anchor_ms and last_evidence_id=anchor_evidence_id
   and exists(select 1 from genesis.ai_sentinel_anchors a
      where a.symbol=ai_sentinel_watches.symbol and a.observed_ms=anchor_ms
        and a.evidence_id=anchor_evidence_id and a.close_price=last_close
        and ((direction='UP' and invalidation<a.close_price and a.close_price<confirmation)
          or (direction='DOWN' and confirmation<a.close_price and a.close_price<invalidation))));
create policy ai_sentinel_owner_cancel on genesis.ai_sentinel_watches for update to veto_research_api
 using(actor::text=current_setting('genesis.actor',true) and state='WATCHING')
 with check(actor::text=current_setting('genesis.actor',true) and state='CANCELLED');
create policy ai_sentinel_worker_read on genesis.ai_sentinel_watches for select to veto_research_worker using(true);
create policy ai_sentinel_worker_update on genesis.ai_sentinel_watches for update to veto_research_worker
 using(state='WATCHING') with check(state in ('WATCHING','CONFIRMED','INVALIDATED','EXPIRED','DATA_GAP'));
create table genesis.ai_sentinel_limits(
 actor uuid not null, day date not null,
 used integer not null check(used between 1 and 30),
 primary key(actor,day)
);
alter table genesis.ai_sentinel_limits enable row level security;
revoke all on genesis.ai_sentinel_limits from public;
grant select,insert on genesis.ai_sentinel_limits to veto_research_api;
grant update(used) on genesis.ai_sentinel_limits to veto_research_api;
create policy ai_sentinel_limit_owner on genesis.ai_sentinel_limits to veto_research_api
 using(actor::text=current_setting('genesis.actor',true))
 with check(actor::text=current_setting('genesis.actor',true));
commit;
