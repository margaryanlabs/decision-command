-- VETO evidence-safe warm-to-cold COPY, stage 1.
-- No destructive retention is enabled in this migration. Raw observations
-- and every referenced hypothesis/peer baseline remain in their tables.
-- Bundles store a canonical, SHA256-checksummed, full-fidelity copy of all
-- original raw tick fields. Archive copy can be verified, never rewritten.
-- Stage 2 (deletion of unreferenced rows) REQUIRES a separate migration.

create table if not exists public.veto_discovery_sr_archive_bundles(
  request_id bigint primary key references public.veto_discovery_sr_requests(request_id),
  protocol text not null default 'veto-immutable-receipt-bundle-v1'
    check(protocol='veto-immutable-receipt-bundle-v1'),
  original_received_at timestamptz not null,
  row_count integer not null check(row_count>=8 and row_count<=500),
  full_payload jsonb not null check(jsonb_typeof(full_payload)='array'),
  payload_sha256 text not null check(payload_sha256~'^[0-9a-f]{64}$'),
  copied_at timestamptz not null default clock_timestamp(),
  original_preserved boolean not null default true check(original_preserved=true),
  constraint veto_archive_full_payload_count check(jsonb_array_length(full_payload)=row_count)
);
alter table public.veto_discovery_sr_archive_bundles enable row level security;
revoke all on public.veto_discovery_sr_archive_bundles from public,anon,authenticated;
-- Raw archive is not exposed to browsers: use public, tiny audit receipts.
create trigger veto_discovery_sr_archived_bundle_immutable before update or delete
 on public.veto_discovery_sr_archive_bundles for each row
 execute function public.veto_discovery_sr_immutable();

create table if not exists public.veto_discovery_sr_archive_receipts(
  request_id bigint primary key references public.veto_discovery_sr_requests(request_id),
  archive_protocol text not null default 'veto-immutable-receipt-bundle-v1',
  original_received_at timestamptz not null,
  row_count integer not null check(row_count>=8),
  payload_sha256 text not null check(payload_sha256~'^[0-9a-f]{64}$'),
  verified_at timestamptz not null default clock_timestamp(),
  source_rows_retained boolean not null default true check(source_rows_retained=true)
);
alter table public.veto_discovery_sr_archive_receipts enable row level security;
revoke all on public.veto_discovery_sr_archive_receipts from public,anon,authenticated;
grant select on public.veto_discovery_sr_archive_receipts to anon,authenticated;
create policy "public archive copy receipts only" on public.veto_discovery_sr_archive_receipts
 for select to anon,authenticated using(true);
create trigger veto_discovery_sr_archived_receipt_immutable before update or delete
 on public.veto_discovery_sr_archive_receipts for each row
 execute function public.veto_discovery_sr_immutable();

create or replace function public.veto_discovery_sr_archive_one(p_request_id bigint)
returns boolean language plpgsql security definer set search_path=''
as $$
declare
  v_request record;
  v_data jsonb;
  v_rows integer;
  v_min timestamptz;
  v_max timestamptz;
  v_sha text;
  v_existed record;
  v_created boolean := false;
begin
  if p_request_id is null then return false; end if;
  select r.status,r.queued_at into v_request
    from public.veto_discovery_sr_requests r
    where r.request_id=p_request_id for update;
  if not found or v_request.status<>'INGESTED'
    or v_request.queued_at>clock_timestamp()-interval '65 minutes'
    then return false; end if;

  -- Copy every field needed to reconstruct a complete, immutable raw tick.
  -- Decimal values remain numeric JSONB, not imprecise binary floating values.
  select jsonb_agg(jsonb_build_array(
    t.symbol,t.observed_at,t.price,t.change24h_pct,t.volume24h_usd,
    t.oi_usd,t.funding,t.source) order by t.symbol),
    count(*),min(t.observed_at),max(t.observed_at)
  into v_data,v_rows,v_min,v_max
  from public.veto_discovery_sr_ticks t
  where t.request_id=p_request_id;
  if v_rows<8 or v_rows>500 or v_min is distinct from v_max then return false; end if;
  v_sha:=pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(v_data::text,'UTF8')),'hex');

  select b.row_count,b.payload_sha256,b.original_received_at,b.full_payload
    into v_existed from public.veto_discovery_sr_archive_bundles b
    where b.request_id=p_request_id;
  if found then
    if v_existed.row_count<>v_rows or v_existed.payload_sha256<>v_sha
      or v_existed.original_received_at<>v_min or v_existed.full_payload<>v_data
      then raise exception 'VETO_ARCHIVE_MISMATCH_REQUEST_%',p_request_id; end if;
  else
    insert into public.veto_discovery_sr_archive_bundles(
      request_id,original_received_at,row_count,full_payload,payload_sha256)
    values(p_request_id,v_min,v_rows,v_data,v_sha);
    v_created:=true;
  end if;

  -- Re-read the stored bundle, not merely the in-memory input, for the
  -- publicly readable "COPY_VERIFIED" audit receipt.
  if not exists(
    select 1 from public.veto_discovery_sr_archive_bundles b
    where b.request_id=p_request_id and b.row_count=v_rows
      and b.original_received_at=v_min
      and b.full_payload=v_data
      and b.payload_sha256=v_sha
      and b.payload_sha256=pg_catalog.encode(
          pg_catalog.sha256(pg_catalog.convert_to(b.full_payload::text,'UTF8')),'hex')
  ) then raise exception 'VETO_ARCHIVE_RESTORED_COPY_FAILED_%',p_request_id; end if;
  insert into public.veto_discovery_sr_archive_receipts(
    request_id,original_received_at,row_count,payload_sha256)
  values(p_request_id,v_min,v_rows,v_sha)
  on conflict(request_id) do nothing;
  if not exists(
    select 1 from public.veto_discovery_sr_archive_receipts a
    where a.request_id=p_request_id and a.row_count=v_rows and a.payload_sha256=v_sha
      and a.original_received_at=v_min
  ) then raise exception 'VETO_ARCHIVE_PUBLIC_RECEIPT_MISMATCH_%',p_request_id; end if;
  return v_created;
end $$;
revoke all on function public.veto_discovery_sr_archive_one(bigint) from public,anon,authenticated;

create or replace function public.veto_discovery_sr_archive_weekly_cold()
returns integer language plpgsql security definer set search_path=''
as $$
declare v_request record;v_copied integer:=0;
begin
  if not pg_catalog.pg_try_advisory_xact_lock(4761292029) then return 0; end if;
  for v_request in
    select r.request_id from public.veto_discovery_sr_requests r
    where r.status='INGESTED'
      and r.queued_at<clock_timestamp()-interval '7 days'
      and not exists(select 1 from public.veto_discovery_sr_archive_bundles a
                     where a.request_id=r.request_id)
    order by r.request_id asc limit 200
  loop
    if public.veto_discovery_sr_archive_one(v_request.request_id) then
      v_copied:=v_copied+1;
    end if;
  end loop;
  return v_copied;
end $$;
revoke all on function public.veto_discovery_sr_archive_weekly_cold() from public,anon,authenticated;
select cron.schedule('veto-discovery-safe-bundle-15min','*/15 * * * *',
  'select public.veto_discovery_sr_archive_weekly_cold()');
