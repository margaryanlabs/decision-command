-- VETO Charts V117 / prospective audit chain for NEW Paper observations.
-- The chain lives in the same Supabase PostgreSQL instance, so it detects
-- ordinary row edits/deletes but it is NOT an independent, immutable archive.
-- It NEVER backfills legacy observations with invented policy attestations.
-- An external checkpoint of a public chain head may be stored separately.
CREATE TABLE IF NOT EXISTS public.veto_chart_paper_audit_chain (
 run_id uuid NOT NULL REFERENCES public.veto_chart_paper_agents(id),
 seq bigint NOT NULL CHECK (seq>0),
 event_type text NOT NULL CHECK (event_type IN ('TICK','FILL')),
 event_slot timestamptz NOT NULL,
 fill_id uuid NULL,
 payload jsonb NOT NULL,
 evaluator_source_tag text NULL CHECK (
   evaluator_source_tag IS NULL OR evaluator_source_tag ~ '^[0-9a-f]{12}$'),
 execution_policy_hash text NOT NULL CHECK (execution_policy_hash ~ '^[0-9a-f]{64}$'),
 previous_hash text NOT NULL CHECK (previous_hash ~ '^[0-9a-f]{64}$'),
 event_hash text NOT NULL CHECK (event_hash ~ '^[0-9a-f]{64}$'),
 created_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp(),
 PRIMARY KEY(run_id,seq),
 UNIQUE(run_id,event_type,event_slot),
 CHECK((event_type='TICK' AND fill_id IS NULL) OR
       (event_type='FILL' AND fill_id IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS veto_chart_paper_audit_chain_latest
 ON public.veto_chart_paper_audit_chain(run_id,seq DESC);
ALTER TABLE public.veto_chart_paper_audit_chain ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.veto_chart_paper_audit_chain FROM PUBLIC,anon,authenticated;
-- No direct RLS policy; only narrowly scoped SECURITY DEFINER read RPC.
CREATE OR REPLACE FUNCTION public.veto_chart_paper_audit_event()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET TimeZone='UTC'
AS $v117_trigger$
DECLARE
 v_type text;
 v_payload jsonb;
 v_source text;
 v_policy text;
 v_previous text := repeat('0',64);
 v_seq bigint := 1;
 v_hash text;
 v_key text;
BEGIN
 IF TG_OP<>'INSERT' OR TG_TABLE_SCHEMA<>'public'
    OR TG_TABLE_NAME NOT IN ('veto_chart_paper_ticks','veto_chart_paper_fills')
 THEN RAISE EXCEPTION 'V117_INVALID_AUDIT_SOURCE'; END IF;
 IF NEW.run_id IS NULL OR NEW.slot IS NULL
 THEN RAISE EXCEPTION 'V117_INVALID_AUDIT_EVENT'; END IF;
 v_type:=CASE WHEN TG_TABLE_NAME='veto_chart_paper_ticks' THEN 'TICK' ELSE 'FILL' END;
 v_payload:=to_jsonb(NEW);
 v_source:=substring(NEW.reason FROM 'PV:([0-9a-f]{12})');
 -- Fingerprint of the exact server SQL execution and risk policy
 -- at the moment of recording, including fees, slippage and stops.
 v_policy:=pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(
   pg_catalog.pg_get_functiondef(
    'public.veto_chart_paper_worker_record(uuid,numeric,timestamptz,text,text)'::regprocedure
   ),'UTF8')),'hex');
 -- Distinct per-run lock makes the sequence/hash stable under concurrency.
 PERFORM pg_catalog.pg_advisory_xact_lock(
  pg_catalog.hashtextextended(NEW.run_id::text,117));
 SELECT seq+1,event_hash INTO v_seq,v_previous
 FROM public.veto_chart_paper_audit_chain
 WHERE run_id=NEW.run_id ORDER BY seq DESC LIMIT 1;
 v_seq:=coalesce(v_seq,1);
 v_previous:=coalesce(v_previous,repeat('0',64));
 v_key:=NEW.run_id::text||'|'||v_seq::text||'|'||v_type||'|'||
    (pg_catalog.date_part('epoch',NEW.slot)::numeric*1000000)::bigint::text||'|'||coalesce(v_source,'UNATTESTED');
 v_hash:=pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(
   v_previous||'|'||v_key||'|'||v_policy||'|'||v_payload::text,
   'UTF8')),'hex');
 INSERT INTO public.veto_chart_paper_audit_chain
 (run_id,seq,event_type,event_slot,fill_id,payload,evaluator_source_tag,
  execution_policy_hash,previous_hash,event_hash)
 VALUES (NEW.run_id,v_seq,v_type,NEW.slot,
  CASE WHEN v_type='FILL' THEN (v_payload->>'id')::uuid ELSE NULL END,
  v_payload,v_source,v_policy,v_previous,v_hash);
 RETURN NEW;
END
$v117_trigger$;
REVOKE ALL ON FUNCTION public.veto_chart_paper_audit_event()
 FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS veto_chart_paper_audit_tick_v117 ON public.veto_chart_paper_ticks;
CREATE TRIGGER veto_chart_paper_audit_tick_v117 AFTER INSERT
 ON public.veto_chart_paper_ticks FOR EACH ROW
 EXECUTE FUNCTION public.veto_chart_paper_audit_event();
DROP TRIGGER IF EXISTS veto_chart_paper_audit_fill_v117 ON public.veto_chart_paper_fills;
CREATE TRIGGER veto_chart_paper_audit_fill_v117 AFTER INSERT
 ON public.veto_chart_paper_fills FOR EACH ROW
 EXECUTE FUNCTION public.veto_chart_paper_audit_event();

CREATE OR REPLACE FUNCTION public.veto_chart_paper_audit_status(p_run_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path='' SET TimeZone='UTC'
AS $v117_status$
DECLARE
 v_uid uuid := (SELECT auth.uid());
 v_run public.veto_chart_paper_agents%ROWTYPE;
 v_total bigint;
 v_bad_chain bigint;
 v_source_errors bigint;
 v_first timestamptz;
 v_last timestamptz;
 v_head text;
 v_policy_versions bigint;
 v_source_versions bigint;
 v_tagged bigint;
 v_unversioned bigint;
BEGIN
 IF v_uid IS NULL THEN RAISE EXCEPTION 'SIGN_IN_REQUIRED'; END IF;
 IF p_run_id IS NULL THEN RAISE EXCEPTION 'INVALID_RUN'; END IF;
 SELECT * INTO v_run FROM public.veto_chart_paper_agents
 WHERE id=p_run_id AND
  (public_observer=true OR (owner_user_id=v_uid AND public_observer=false));
 IF NOT FOUND THEN RAISE EXCEPTION 'PAPER_RUN_NOT_FOUND'; END IF;
 -- Verifies the hash links and the ORIGINAL payloads against current source
 -- records. Does not make a privileged DB administrator unable to rewrite data.
 WITH ordered AS (
  SELECT a.*,lag(a.seq) OVER (ORDER BY a.seq) previous_seq,
   lag(a.event_hash) OVER (ORDER BY a.seq) actual_previous_hash
  FROM public.veto_chart_paper_audit_chain a WHERE a.run_id=p_run_id
 ),checks AS (
  SELECT a.*,
    (a.event_hash=pg_catalog.encode(pg_catalog.sha256(
       pg_catalog.convert_to(
         a.previous_hash||'|'||a.run_id::text||'|'||a.seq::text||'|'||
         a.event_type||'|'||(pg_catalog.date_part('epoch',a.event_slot)::numeric*1000000)::bigint::text||'|'||
         coalesce(a.evaluator_source_tag,'UNATTESTED')||'|'||
         a.execution_policy_hash||'|'||a.payload::text,
       'UTF8')),'hex')
       AND a.previous_hash=coalesce(a.actual_previous_hash,repeat('0',64))
       AND a.seq=coalesce(a.previous_seq+1,1)
     ) AS valid_chain,
     CASE WHEN a.event_type='TICK' THEN
       EXISTS(SELECT 1 FROM public.veto_chart_paper_ticks t
        WHERE t.run_id=a.run_id AND t.slot=a.event_slot
        AND to_jsonb(t)=a.payload)
     ELSE
       EXISTS(SELECT 1 FROM public.veto_chart_paper_fills f
        WHERE f.id=a.fill_id AND f.run_id=a.run_id
        AND to_jsonb(f)=a.payload)
     END AS matches_current_source
  FROM ordered a
 )
 SELECT count(*),count(*) FILTER (WHERE NOT valid_chain),
 count(*) FILTER (WHERE NOT matches_current_source),
 min(event_slot),max(event_slot),
 count(DISTINCT execution_policy_hash),
 count(DISTINCT evaluator_source_tag),
 count(*) FILTER (WHERE evaluator_source_tag IS NOT NULL),
 count(*) FILTER (WHERE evaluator_source_tag IS NULL)
 INTO v_total,v_bad_chain,v_source_errors,v_first,v_last,
   v_policy_versions,v_source_versions,v_tagged,v_unversioned
 FROM checks;
 SELECT event_hash INTO v_head FROM public.veto_chart_paper_audit_chain
 WHERE run_id=p_run_id ORDER BY seq DESC LIMIT 1;
 RETURN pg_catalog.jsonb_build_object(
  'schema_version',1,'mode','PAPER_AUDIT_CHAIN_V117',
  'run_id',p_run_id,'public_observer',v_run.public_observer,
  'recorded_events',v_total,
  'first_recorded_slot',v_first,'last_recorded_slot',v_last,
  'chain_head_sha256',v_head,
  'invalid_chain_links',v_bad_chain,
  'source_payload_mismatches',v_source_errors,
  'local_integrity',CASE
    WHEN v_total=0 THEN 'NO_V117_EVENTS'
    WHEN v_bad_chain>0 OR v_source_errors>0 THEN 'MISMATCH_DETECTED'
    ELSE 'IN_DATABASE_CHAIN_MATCHES' END,
  'execution_policy_versions',v_policy_versions,
  'evaluator_source_versions',v_source_versions,
  'tagged_events',v_tagged,'unversioned_events',v_unversioned,
  'historical_events_backfilled',false,
  'external_immutable_archive_verified',false,
  'eligible_for_real_trading',false,
  'limitations',pg_catalog.jsonb_build_array(
    'Starts prospectively with V117; earlier events are not backfilled',
    'Same-database chain can be rewritten by a privileged database administrator',
    'Not an independent immutable archive; external anchoring required',
    'Evaluator code and SQL execution policy hashes do not attest environment/secrets',
    'Verification does not establish real trading profitability'
  )
 );
END
$v117_status$;
REVOKE ALL ON FUNCTION public.veto_chart_paper_audit_status(uuid)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.veto_chart_paper_audit_status(uuid)
 TO authenticated;
COMMENT ON FUNCTION public.veto_chart_paper_audit_status(uuid)
 IS 'Read-only owner/public V117 prospective audit chain integrity status; not independent immutability.';
