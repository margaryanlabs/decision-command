-- VETO Charts V171 / REVIEW-ONLY SQL PROPOSAL. NEVER AUTO-APPLY.
-- File deliberately lives under docs/, NOT supabase/migrations/.
-- Only for the independent VETO Charts Supabase project, NEVER institutional DB.
-- This records a CLIENT CLAIM + SERVER RECEIPT TIME. It is NOT verified
-- exchange evidence, independent alpha, or a Decision→Paper execution link.
-- Requires two-real-owner RLS/RPC review, source licensing and release approval.

CREATE TABLE IF NOT EXISTS public.veto_chart_research_observations_v171 (
 id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
 owner_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 received_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp(),
 local_decision_id text NOT NULL CHECK(
   local_decision_id ~ '^v170-local-[a-f0-9]{64}$'),
 local_sha256 text NOT NULL CHECK(local_sha256 ~ '^[a-f0-9]{64}$'),
 local_rules_sha256 text NOT NULL CHECK(local_rules_sha256 ~ '^[a-f0-9]{64}$'),
 local_source_sha256 text NOT NULL CHECK(local_source_sha256 ~ '^[a-f0-9]{64}$'),
 instrument_id text NOT NULL CHECK(instrument_id IN (
   'HYPERLIQUID:PERP:BTC','HYPERLIQUID:PERP:ETH',
   'BINANCE:SPOT:BTCUSDT','BINANCE:SPOT:ETHUSDT',
   'BINANCE:USDM:BTCUSDT','BINANCE:USDM:ETHUSDT')),
 protocol text NOT NULL CHECK(protocol IN ('ADAPTIVE_TREND','CONFIRMED_BREAKOUT')),
 research_status text NOT NULL CHECK(research_status IN ('NO_TRADE','RESEARCH_CANDIDATE')),
 claimed_as_of_ms bigint NOT NULL CHECK(claimed_as_of_ms>0),
 server_submission_sha256 text NOT NULL CHECK(server_submission_sha256 ~ '^[a-f0-9]{64}$'),
 provenance text NOT NULL DEFAULT 'CLIENT_SUBMITTED_UNVERIFIED'
   CHECK(provenance='CLIENT_SUBMITTED_UNVERIFIED'),
 outcome_evidence_state text NOT NULL DEFAULT 'NOT_CONNECTED'
   CHECK(outcome_evidence_state='NOT_CONNECTED'),
 paper_run_id uuid NULL CHECK(paper_run_id IS NULL),
 execution_id uuid NULL CHECK(execution_id IS NULL),
 outcome_id uuid NULL CHECK(outcome_id IS NULL),
 attributed_pnl_usd numeric NULL CHECK(attributed_pnl_usd IS NULL),
 authorizes_order boolean NOT NULL DEFAULT false CHECK(authorizes_order IS FALSE),
 UNIQUE(owner_user_id,local_decision_id),
 CHECK(local_decision_id = 'v170-local-' || local_sha256)
);
CREATE INDEX IF NOT EXISTS veto_chart_research_observations_v171_owner
 ON public.veto_chart_research_observations_v171(owner_user_id,received_at DESC);
ALTER TABLE public.veto_chart_research_observations_v171 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.veto_chart_research_observations_v171
 FROM PUBLIC,anon,authenticated;
-- Deliberately NO direct table RLS policies: only two scoped RPCs below.
-- Do not add any client UPDATE/DELETE or any Paper reconciliation trigger.

CREATE OR REPLACE FUNCTION public.veto_chart_research_capture_v171(p_receipt jsonb)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path='' SET "TimeZone" TO 'UTC'
AS $v171_capture$
DECLARE
 v_uid uuid := (SELECT auth.uid());
 v_payload_bytes integer;
 v_sha text;
 v_rules text;
 v_source text;
 v_instrument text;
 v_protocol text;
 v_status text;
 v_asof_ms bigint;
 v_now timestamptz := pg_catalog.clock_timestamp();
 v_id uuid;
 v_existing_submission_sha256 text;
 v_submission_sha256 text;
 v_rows integer;
BEGIN
 IF v_uid IS NULL THEN RAISE EXCEPTION 'SIGN_IN_REQUIRED' USING ERRCODE='42501'; END IF;
 IF p_receipt IS NULL OR pg_catalog.jsonb_typeof(p_receipt)<>'object'
 THEN RAISE EXCEPTION 'INVALID_CLIENT_RECEIPT' USING ERRCODE='22023'; END IF;
 v_payload_bytes:=pg_catalog.octet_length(p_receipt::text);
 IF v_payload_bytes<100 OR v_payload_bytes>150000
 THEN RAISE EXCEPTION 'RECEIPT_SIZE_LIMIT' USING ERRCODE='22023'; END IF;
 -- Client-only claims must NEVER imply exchange authentication or order authority.
 IF p_receipt->>'kind' IS DISTINCT FROM 'VETO_CHARTS_LOCAL_RESEARCH_EVIDENCE_V170'
    OR p_receipt->>'registryVersion' IS DISTINCT FROM 'VETO_CHARTS_RESEARCH_REGISTRY_V170'
    OR p_receipt->>'stage' IS DISTINCT FROM 'RESEARCH_ONLY'
    OR p_receipt->>'implementation' IS DISTINCT FROM 'V168_RESEARCH_1'
    OR p_receipt->'sourceBound' IS DISTINCT FROM 'true'::jsonb
    OR p_receipt->'localSnapshotOnly' IS DISTINCT FROM 'true'::jsonb
    OR p_receipt->'persistedToOwnerLedger' IS DISTINCT FROM 'false'::jsonb
    OR p_receipt->'independentExchangeAttestation' IS DISTINCT FROM 'false'::jsonb
    OR p_receipt->'prospectiveServerRegistration' IS DISTINCT FROM 'false'::jsonb
    OR p_receipt->'independentlyValidated' IS DISTINCT FROM 'false'::jsonb
    OR p_receipt->'authorizesLiveOrder' IS DISTINCT FROM 'false'::jsonb
    OR p_receipt->'authorizesPaperOrder' IS DISTINCT FROM 'false'::jsonb
    OR p_receipt->'paperRunId' IS DISTINCT FROM 'null'::jsonb
    OR p_receipt->'executionId' IS DISTINCT FROM 'null'::jsonb
    OR p_receipt->'outcomeId' IS DISTINCT FROM 'null'::jsonb
    OR p_receipt->'realizedPnlUsd' IS DISTINCT FROM 'null'::jsonb
 THEN RAISE EXCEPTION 'FORBIDDEN_RESEARCH_CLAIM' USING ERRCODE='22023'; END IF;
 IF NOT(p_receipt ?& ARRAY['sha256','rulesSha256','sourceSha256',
     'decisionId','input','evaluation','paperRunId','executionId',
     'outcomeId','realizedPnlUsd'])
 THEN RAISE EXCEPTION 'INCOMPLETE_CLIENT_RECEIPT' USING ERRCODE='22023'; END IF;
 v_sha:=p_receipt->>'sha256';
 v_rules:=p_receipt->>'rulesSha256';
 v_source:=p_receipt->>'sourceSha256';
 IF v_sha IS NULL OR v_sha !~ '^[a-f0-9]{64}$'
    OR v_rules IS NULL OR v_rules !~ '^[a-f0-9]{64}$'
    OR v_source IS NULL OR v_source !~ '^[a-f0-9]{64}$'
    OR p_receipt->>'decisionId' IS DISTINCT FROM 'v170-local-'||v_sha
 THEN RAISE EXCEPTION 'INVALID_RESEARCH_HASH_CLAIM' USING ERRCODE='22023'; END IF;
 v_instrument:=p_receipt->'input'->>'instrumentId';
 v_protocol:=p_receipt->'evaluation'->>'protocol';
 v_status:=p_receipt->'evaluation'->>'status';
 IF p_receipt->'evaluation'->>'version' IS DISTINCT FROM 'V168_RESEARCH_1'
    OR (v_protocol='ADAPTIVE_TREND' AND p_receipt->>'registryId' IS DISTINCT FROM 'VETO_ADAPTIVE_TREND')
    OR (v_protocol='CONFIRMED_BREAKOUT' AND p_receipt->>'registryId' IS DISTINCT FROM 'VETO_CONFIRMED_BREAKOUT')
    OR v_instrument IS NULL OR v_instrument NOT IN (
     'HYPERLIQUID:PERP:BTC','HYPERLIQUID:PERP:ETH',
     'BINANCE:SPOT:BTCUSDT','BINANCE:SPOT:ETHUSDT',
     'BINANCE:USDM:BTCUSDT','BINANCE:USDM:ETHUSDT')
    OR v_protocol IS NULL OR v_protocol NOT IN ('ADAPTIVE_TREND','CONFIRMED_BREAKOUT')
    OR v_status IS NULL OR v_status NOT IN ('NO_TRADE','RESEARCH_CANDIDATE')
    OR p_receipt->'evaluation'->>'instrumentId' IS DISTINCT FROM v_instrument
 THEN RAISE EXCEPTION 'INVALID_RESEARCH_IDENTITY' USING ERRCODE='22023'; END IF;
 IF (p_receipt->'input'->>'asOf' ~ '^[0-9]{12,14}$') IS DISTINCT FROM true
    OR p_receipt->'evaluation'->>'asOf' IS DISTINCT FROM p_receipt->'input'->>'asOf'
 THEN RAISE EXCEPTION 'INVALID_RESEARCH_CLOCK' USING ERRCODE='22023'; END IF;
 v_asof_ms:=(p_receipt->'input'->>'asOf')::bigint;
 -- Prospective *receipt time* only. The client MAY have fabricated the input.
 IF pg_catalog.to_timestamp(v_asof_ms / 1000.0) > v_now + INTERVAL '10 seconds'
    OR pg_catalog.to_timestamp(v_asof_ms / 1000.0) < v_now - INTERVAL '10 minutes'
 THEN RAISE EXCEPTION 'STALE_OR_FUTURE_CLIENT_CLAIM' USING ERRCODE='22023'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_uid::text,171));
 SELECT COUNT(*) INTO v_rows
 FROM public.veto_chart_research_observations_v171
 WHERE owner_user_id=v_uid AND received_at>=v_now-INTERVAL '24 hours';
 IF v_rows>=100
 THEN RAISE EXCEPTION 'DAILY_RESEARCH_RECEIPT_QUOTA' USING ERRCODE='54000'; END IF;
 -- Distinct server-side submission digest. It is NOT the local WebCrypto hash.
 v_submission_sha256:=pg_catalog.encode(pg_catalog.sha256(
   pg_catalog.convert_to(p_receipt::text,'UTF8')),'hex');
 INSERT INTO public.veto_chart_research_observations_v171
 (owner_user_id,local_decision_id,local_sha256,local_rules_sha256,
  local_source_sha256,instrument_id,protocol,research_status,claimed_as_of_ms,
  server_submission_sha256)
 VALUES(v_uid,'v170-local-'||v_sha,v_sha,v_rules,v_source,
   v_instrument,v_protocol,v_status,v_asof_ms,
   v_submission_sha256)
 ON CONFLICT(owner_user_id,local_decision_id) DO NOTHING
 RETURNING id INTO v_id;
 IF v_id IS NULL THEN
   SELECT id,server_submission_sha256 INTO v_id,v_existing_submission_sha256
   FROM public.veto_chart_research_observations_v171
   WHERE owner_user_id=v_uid AND local_decision_id='v170-local-'||v_sha;
   IF v_id IS NULL OR v_existing_submission_sha256 IS DISTINCT FROM v_submission_sha256
   THEN RAISE EXCEPTION 'CONFLICTING_CLIENT_RECEIPT_DIGEST' USING ERRCODE='23505'; END IF;
 END IF;
 RETURN pg_catalog.jsonb_build_object(
  'kind','VETO_CHARTS_CLIENT_RESEARCH_SUBMISSION_V171',
  'id',v_id,'provenance','CLIENT_SUBMITTED_UNVERIFIED',
  'researchDecisionId','v170-local-'||v_sha,
  'paperRunId',NULL,'outcomeId',NULL,'attributablePaperPnlUsd',NULL,
  'independentSourceVerified',false,'hasDecisionPaperLink',false,
  'authorizesOrder',false);
END
$v171_capture$;
REVOKE ALL ON FUNCTION public.veto_chart_research_capture_v171(jsonb)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.veto_chart_research_capture_v171(jsonb)
 TO authenticated;

CREATE OR REPLACE FUNCTION public.veto_chart_research_my_receipts_v171(p_limit integer DEFAULT 20)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path='' SET "TimeZone" TO 'UTC'
AS $v171_list$
DECLARE
 v_uid uuid := (SELECT auth.uid());
 v_results jsonb;
BEGIN
 IF v_uid IS NULL THEN RAISE EXCEPTION 'SIGN_IN_REQUIRED' USING ERRCODE='42501'; END IF;
 IF p_limit IS NULL OR p_limit<1 OR p_limit>50
 THEN RAISE EXCEPTION 'INVALID_LIMIT' USING ERRCODE='22023'; END IF;
 SELECT COALESCE(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
   'id',r.id,'receivedAt',r.received_at,'researchDecisionId',r.local_decision_id,
   'instrumentId',r.instrument_id,'protocol',r.protocol,
   'researchStatus',r.research_status,'provenance',r.provenance,
   'paperRunId',NULL,'outcomeId',NULL,'attributablePaperPnlUsd',NULL,
   'hasDecisionPaperLink',false,'authorizesOrder',false
 ) ORDER BY r.received_at DESC),'[]'::jsonb)
 INTO v_results FROM (
   SELECT * FROM public.veto_chart_research_observations_v171
   WHERE owner_user_id=v_uid ORDER BY received_at DESC LIMIT p_limit
 ) r;
 RETURN pg_catalog.jsonb_build_object(
   'kind','VETO_CHARTS_CLIENT_RESEARCH_HISTORY_V171',
   'ownerScoped',true,'verifiedExchangeSource',false,
   'independentlyAttested',false,'records',v_results);
END
$v171_list$;
REVOKE ALL ON FUNCTION public.veto_chart_research_my_receipts_v171(integer)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.veto_chart_research_my_receipts_v171(integer)
 TO authenticated;
COMMENT ON TABLE public.veto_chart_research_observations_v171
 IS 'Consumer Charts only: prospective server timestamp of CLIENT-SUBMITTED research claims, NOT independently verified exchange evidence, no Paper/Live link.';
) IS DISTINCT FROM true
    OR p_receipt->'evaluation'->>'asOf' IS DISTINCT FROM p_receipt->'input'->>'asOf'
 THEN RAISE EXCEPTION 'INVALID_RESEARCH_CLOCK' USING ERRCODE='22023'; END IF;
 v_asof_ms:=(p_receipt->'input'->>'asOf')::bigint;
 -- Prospective *receipt time* only. The client MAY have fabricated the input.
 IF pg_catalog.to_timestamp(v_asof_ms / 1000.0) > v_now + INTERVAL '10 seconds'
    OR pg_catalog.to_timestamp(v_asof_ms / 1000.0) < v_now - INTERVAL '10 minutes'
 THEN RAISE EXCEPTION 'STALE_OR_FUTURE_CLIENT_CLAIM' USING ERRCODE='22023'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_uid::text,171));
 SELECT COUNT(*) INTO v_rows
 FROM public.veto_chart_research_observations_v171
 WHERE owner_user_id=v_uid AND received_at>=v_now-INTERVAL '24 hours';
 IF v_rows>=100
 THEN RAISE EXCEPTION 'DAILY_RESEARCH_RECEIPT_QUOTA' USING ERRCODE='54000'; END IF;
 -- Distinct server-side submission digest. It is NOT the local WebCrypto hash.
 INSERT INTO public.veto_chart_research_observations_v171
 (owner_user_id,local_decision_id,local_sha256,local_rules_sha256,
  local_source_sha256,instrument_id,protocol,research_status,claimed_as_of_ms,
  server_submission_sha256)
 VALUES(v_uid,'v170-local-'||v_sha,v_sha,v_rules,v_source,
   v_instrument,v_protocol,v_status,v_asof_ms,
   pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(p_receipt::text,'UTF8')),'hex'))
 ON CONFLICT(owner_user_id,local_decision_id) DO NOTHING
 RETURNING id INTO v_id;
 IF v_id IS NULL THEN
   SELECT id INTO v_id FROM public.veto_chart_research_observations_v171
   WHERE owner_user_id=v_uid AND local_decision_id='v170-local-'||v_sha;
 END IF;
 RETURN pg_catalog.jsonb_build_object(
  'kind','VETO_CHARTS_CLIENT_RESEARCH_SUBMISSION_V171',
  'id',v_id,'provenance','CLIENT_SUBMITTED_UNVERIFIED',
  'researchDecisionId','v170-local-'||v_sha,
  'paperRunId',NULL,'outcomeId',NULL,'attributablePaperPnlUsd',NULL,
  'independentSourceVerified',false,'hasDecisionPaperLink',false,
  'authorizesOrder',false);
END
$v171_capture$;
REVOKE ALL ON FUNCTION public.veto_chart_research_capture_v171(jsonb)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.veto_chart_research_capture_v171(jsonb)
 TO authenticated;

CREATE OR REPLACE FUNCTION public.veto_chart_research_my_receipts_v171(p_limit integer DEFAULT 20)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path='' SET "TimeZone" TO 'UTC'
AS $v171_list$
DECLARE
 v_uid uuid := (SELECT auth.uid());
 v_results jsonb;
BEGIN
 IF v_uid IS NULL THEN RAISE EXCEPTION 'SIGN_IN_REQUIRED' USING ERRCODE='42501'; END IF;
 IF p_limit IS NULL OR p_limit<1 OR p_limit>50
 THEN RAISE EXCEPTION 'INVALID_LIMIT' USING ERRCODE='22023'; END IF;
 SELECT COALESCE(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
   'id',r.id,'receivedAt',r.received_at,'researchDecisionId',r.local_decision_id,
   'instrumentId',r.instrument_id,'protocol',r.protocol,
   'researchStatus',r.research_status,'provenance',r.provenance,
   'paperRunId',NULL,'outcomeId',NULL,'attributablePaperPnlUsd',NULL,
   'hasDecisionPaperLink',false,'authorizesOrder',false
 ) ORDER BY r.received_at DESC),'[]'::jsonb)
 INTO v_results FROM (
   SELECT * FROM public.veto_chart_research_observations_v171
   WHERE owner_user_id=v_uid ORDER BY received_at DESC LIMIT p_limit
 ) r;
 RETURN pg_catalog.jsonb_build_object(
   'kind','VETO_CHARTS_CLIENT_RESEARCH_HISTORY_V171',
   'ownerScoped',true,'verifiedExchangeSource',false,
   'independentlyAttested',false,'records',v_results);
END
$v171_list$;
REVOKE ALL ON FUNCTION public.veto_chart_research_my_receipts_v171(integer)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.veto_chart_research_my_receipts_v171(integer)
 TO authenticated;
COMMENT ON TABLE public.veto_chart_research_observations_v171
 IS 'Consumer Charts only: prospective server timestamp of CLIENT-SUBMITTED research claims, NOT independently verified exchange evidence, no Paper/Live link.';
