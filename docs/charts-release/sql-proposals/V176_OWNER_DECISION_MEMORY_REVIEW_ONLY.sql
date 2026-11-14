-- VETO CHARTS V176 — REVIEW ONLY. DO NOT APPLY WITHOUT A/B RLS + backup QA.
--
-- This is a future migration PROPOSAL, deliberately under docs/, not in
-- supabase/migrations/; no tool applies it to any real project.
--
-- Target ONLY Supabase Labs2 consumer Charts project:
-- https://zomtqhwbkzvgbaxfzxvs.supabase.co
-- NEVER the institutional Decision Command project or its credentials.
--
-- THREE APPEND-ONLY TABLES:
--   server-issued, owner-bound V175 original research anchor (incl NO_TRADE)
--   independently server-fetched subsequent CLOSED price marks (1,6,24 × 4h)
--   independent source-attempt queue fairness/retry journal
-- No client SELECT/INSERT/UPDATE/DELETE (matches existing Charts prospective
-- memory tables); verified Charts SSR owns all bounded reads and writes.
-- No Paper joins or fabricated PnL.
--
-- Before operator applies: run SQL lint, staged transaction, role A/B RLS
-- replay and Supabase database/security advisors. Confirm no colliding names.
BEGIN;

CREATE TABLE public.veto_chart_memory_decisions_v176(
  owner_user_id uuid NOT NULL,
  anchor_id text NOT NULL CHECK(anchor_id ~ '^v175-[0-9a-f]{64}$'),
  instrument_id text NOT NULL CHECK(instrument_id IN (
    'HYPERLIQUID:PERP:BTC','HYPERLIQUID:PERP:ETH'
  )),
  decision_as_of_ms bigint NOT NULL CHECK(decision_as_of_ms > 0),
  reference_closed_at_ms bigint NOT NULL CHECK(
    reference_closed_at_ms > 0 AND
    reference_closed_at_ms % 14400000 = 0 AND
    reference_closed_at_ms <= decision_as_of_ms
  ),
  reference_close numeric(38,12) NOT NULL CHECK(reference_close > 0),
  issuer_at_ms bigint NOT NULL CHECK(issuer_at_ms >= decision_as_of_ms),
  expires_at_ms bigint NOT NULL CHECK(expires_at_ms = issuer_at_ms+1209600000),
  adaptive_trend_status text NOT NULL CHECK(adaptive_trend_status IN (
    'NO_TRADE','RESEARCH_CANDIDATE')),
  adaptive_trend_reason text NOT NULL CHECK(adaptive_trend_reason ~ '^[A-Z_]{3,80}$'),
  confirmed_breakout_status text NOT NULL CHECK(confirmed_breakout_status IN (
    'NO_TRADE','RESEARCH_CANDIDATE')),
  confirmed_breakout_reason text NOT NULL CHECK(confirmed_breakout_reason ~ '^[A-Z_]{3,80}$'),
  signed_anchor jsonb NOT NULL CHECK(
    jsonb_typeof(signed_anchor)='object'
    AND octet_length(signed_anchor::text) <= 2400
    AND signed_anchor->>'kind'='VETO_CHARTS_SERVER_PROSPECTIVE_ANCHOR_V175'
    AND signed_anchor->>'anchorId'=anchor_id
    AND signed_anchor->>'instrumentId'=instrument_id
    AND signed_anchor->>'provenance'='CHARTS_SERVER_HMAC_NOT_EXCHANGE_SIGNED'
    AND signed_anchor->>'adaptiveTrendStatus'=adaptive_trend_status
    AND signed_anchor->>'confirmedBreakoutStatus'=confirmed_breakout_status
    AND signed_anchor->>'adaptiveTrendReason'=adaptive_trend_reason
    AND signed_anchor->>'confirmedBreakoutReason'=confirmed_breakout_reason
    AND signed_anchor->'storedInOwnerLedger'='false'::jsonb
    AND signed_anchor->'hasPaperLink'='false'::jsonb
    AND signed_anchor->'paperRunId'='null'::jsonb
    AND signed_anchor->'authorizesPaperOrder'='false'::jsonb
    AND signed_anchor->'authorizesLiveOrder'='false'::jsonb
    AND signed_anchor->'realizedPnlUsd'='null'::jsonb
  ),
  source_provenance text NOT NULL
    DEFAULT 'CHARTS_SERVER_HMAC_NOT_EXCHANGE_SIGNED'
    CHECK(source_provenance='CHARTS_SERVER_HMAC_NOT_EXCHANGE_SIGNED'),
  recorded_at timestamptz NOT NULL DEFAULT now(),
  paper_run_id uuid NULL CHECK(paper_run_id IS NULL),
  executed_trade_id uuid NULL CHECK(executed_trade_id IS NULL),
  realized_pnl_usd numeric NULL CHECK(realized_pnl_usd IS NULL),
  authorizes_order boolean NOT NULL DEFAULT false CHECK(authorizes_order IS FALSE),
  PRIMARY KEY(owner_user_id,anchor_id)
);

CREATE INDEX veto_chart_memory_decisions_v176_due
  ON public.veto_chart_memory_decisions_v176(recorded_at,expires_at_ms);

CREATE TABLE public.veto_chart_memory_marks_v176(
  owner_user_id uuid NOT NULL,
  anchor_id text NOT NULL,
  subsequent_closed_bars smallint NOT NULL
    CHECK(subsequent_closed_bars IN (1,6,24)),
  source_closed_at_ms bigint NOT NULL CHECK(source_closed_at_ms>0),
  source_close numeric(38,12) NOT NULL CHECK(source_close>0),
  price_move_pct numeric(24,8) NOT NULL,
  source_fetched_at_ms bigint NOT NULL
    CHECK(source_fetched_at_ms>=source_closed_at_ms),
  mark_sha256 text NOT NULL CHECK(mark_sha256 ~ '^[0-9a-f]{64}$'),
  source_provenance text NOT NULL DEFAULT
    'CHARTS_SERVER_FETCH_STRUCTURAL_NOT_EXCHANGE_SIGNED'
    CHECK(source_provenance='CHARTS_SERVER_FETCH_STRUCTURAL_NOT_EXCHANGE_SIGNED'),
  collection_mode text NOT NULL CHECK(collection_mode IN (
    'USER_REQUESTED_NOT_CONTINUOUS','SCHEDULED_SERVER_SWEEP'
  )),
  observed_at timestamptz NOT NULL DEFAULT now(),
  realized_pnl_usd numeric NULL CHECK(realized_pnl_usd IS NULL),
  net_trading_return_pct numeric NULL CHECK(net_trading_return_pct IS NULL),
  paper_execution_id uuid NULL CHECK(paper_execution_id IS NULL),
  PRIMARY KEY(owner_user_id,anchor_id,subsequent_closed_bars),
  FOREIGN KEY(owner_user_id,anchor_id)
    REFERENCES public.veto_chart_memory_decisions_v176(owner_user_id,anchor_id)
    ON UPDATE RESTRICT ON DELETE RESTRICT,
  CHECK(source_closed_at_ms % 14400000=0)
);

CREATE INDEX veto_chart_memory_marks_v176_owner
  ON public.veto_chart_memory_marks_v176(owner_user_id,observed_at DESC);

-- A bounded retry log makes the due queue fair during source outages.
-- This does NOT count as a research outcome or PnL observation.
CREATE TABLE public.veto_chart_memory_attempts_v176(
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL,
  anchor_id text NOT NULL,
  attempted_at timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL CHECK(status IN(
    'SOURCE_WITHHELD','SOURCE_UNAVAILABLE','STORAGE_UNAVAILABLE',
    'SAVED','NO_NEW_MARKS'
  )),
  reason text NOT NULL CHECK(reason ~ '^[A-Z_]{3,80}$'),
  FOREIGN KEY(owner_user_id,anchor_id)
    REFERENCES public.veto_chart_memory_decisions_v176(owner_user_id,anchor_id)
    ON UPDATE RESTRICT ON DELETE RESTRICT
);
CREATE INDEX veto_chart_memory_attempts_v176_fairness
 ON public.veto_chart_memory_attempts_v176(
  owner_user_id,anchor_id,attempted_at DESC);

-- Database superusers still control physical retention and backups.
CREATE FUNCTION public.veto_chart_memory_v176_immutable()
RETURNS trigger LANGUAGE plpgsql SET search_path=''
AS $v176_append_only$
BEGIN
 RAISE EXCEPTION 'V176_APPEND_ONLY_RECORD' USING ERRCODE='42501';
END
$v176_append_only$;
CREATE TRIGGER veto_chart_memory_decisions_v176_append_only
BEFORE UPDATE OR DELETE ON public.veto_chart_memory_decisions_v176
FOR EACH ROW EXECUTE FUNCTION public.veto_chart_memory_v176_immutable();
CREATE TRIGGER veto_chart_memory_marks_v176_append_only
BEFORE UPDATE OR DELETE ON public.veto_chart_memory_marks_v176
FOR EACH ROW EXECUTE FUNCTION public.veto_chart_memory_v176_immutable();
CREATE TRIGGER veto_chart_memory_attempts_v176_append_only
BEFORE UPDATE OR DELETE ON public.veto_chart_memory_attempts_v176
FOR EACH ROW EXECUTE FUNCTION public.veto_chart_memory_v176_immutable();
REVOKE ALL ON FUNCTION public.veto_chart_memory_v176_immutable()
 FROM PUBLIC,anon,authenticated;

ALTER TABLE public.veto_chart_memory_decisions_v176 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.veto_chart_memory_marks_v176 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.veto_chart_memory_attempts_v176 ENABLE ROW LEVEL SECURITY;

-- NO browser RLS policies: default-deny direct client access exactly like
-- existing veto_chart_prospective_receipts/outcomes. Verified Charts SSR
-- checks owner JWT and always applies owner_user_id filtering.\n\nREVOKE ALL ON TABLE public.veto_chart_memory_decisions_v176
 FROM PUBLIC,anon,authenticated;
REVOKE ALL ON TABLE public.veto_chart_memory_marks_v176
 FROM PUBLIC,anon,authenticated;
REVOKE ALL ON TABLE public.veto_chart_memory_attempts_v176
 FROM PUBLIC,anon,authenticated;
-- Only an isolated Charts SSR service-role client may record evidence.
GRANT SELECT,INSERT ON TABLE public.veto_chart_memory_decisions_v176
 TO service_role;
GRANT SELECT,INSERT ON TABLE public.veto_chart_memory_marks_v176
 TO service_role;
GRANT SELECT,INSERT ON TABLE public.veto_chart_memory_attempts_v176
 TO service_role;

-- Explicit internal-only queue, invoked by server-side scheduler.
-- SECURITY INVOKER = uses the caller's real table privileges, not definer.
-- RPC has NO anon/authenticated EXECUTE grant. p_limit bounded [1,12].
CREATE FUNCTION public.veto_chart_memory_due_v176(p_limit integer DEFAULT 6)
RETURNS TABLE(owner_user_id uuid, signed_anchor jsonb)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path=''
AS $v176_due$
 SELECT d.owner_user_id,d.signed_anchor
 FROM public.veto_chart_memory_decisions_v176 AS d
 WHERE p_limit BETWEEN 1 AND 12
   AND d.expires_at_ms > (extract(epoch FROM now())*1000)::bigint
   AND d.recorded_at > now()-INTERVAL '14 days'
   AND EXISTS(
    SELECT 1
    FROM (VALUES (1),(6),(24)) AS h(n)
    WHERE d.reference_closed_at_ms+h.n*14400000
          <= (extract(epoch FROM now()-INTERVAL '5 minutes')*1000)::bigint
      AND NOT EXISTS(
        SELECT 1 FROM public.veto_chart_memory_marks_v176 AS m
        WHERE m.owner_user_id=d.owner_user_id AND m.anchor_id=d.anchor_id
          AND m.subsequent_closed_bars=h.n
      )
   )
   -- An unavailable source cannot starve newer owners every sweep.
   AND NOT EXISTS(
     SELECT 1 FROM public.veto_chart_memory_attempts_v176 AS a
     WHERE a.owner_user_id=d.owner_user_id AND a.anchor_id=d.anchor_id
       AND a.attempted_at > now()-INTERVAL '60 minutes'
   )
 ORDER BY d.recorded_at ASC
 LIMIT GREATEST(0,LEAST(p_limit,12))
$v176_due$;
REVOKE ALL ON FUNCTION public.veto_chart_memory_due_v176(integer)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.veto_chart_memory_due_v176(integer)
 TO service_role;

COMMENT ON TABLE public.veto_chart_memory_decisions_v176 IS
 'VETO CHARTS ONLY: server-created prospective research decisions, NO TRADE authority, NOT exchange-signed and NO Paper attribution.';
COMMENT ON TABLE public.veto_chart_memory_marks_v176 IS
 'VETO CHARTS ONLY: subsequent CLOSED server-fetched price marks; NOT trade fills or realized PnL.';
COMMENT ON TABLE public.veto_chart_memory_attempts_v176 IS
 'VETO CHARTS ONLY: bounded automatic source recheck attempts; NOT strategy performance, fills or PnL.';
COMMIT;

-- Required POST-REVIEW A/B test before enabling any code write flag:
-- 1. Owner A server API read -> A only; B server API read -> B only.
-- 2. anon/authenticated direct table SELECT -> denied (no RLS policy/grant).
-- 3. A/B client INSERT/UPDATE/DELETE -> denied. FK cannot be bypassed.
-- 4. service_role may INSERT but UPDATE/DELETE triggers must reject.
-- 5. unauthorized RPC veto_chart_memory_due_v176 -> denied.
-- 6. missing V176 flags -> zero DB writes by Charts SSR.
-- 7. Test deduplication, 1/6/24 chronological close, key rotation,
--    service-role secret isolation, and rollback/retention policy.
),
  FOREIGN KEY(owner_user_id,anchor_id)
    REFERENCES public.veto_chart_memory_decisions_v176(owner_user_id,anchor_id)
    ON UPDATE RESTRICT ON DELETE RESTRICT
);
CREATE INDEX veto_chart_memory_attempts_v176_fairness
 ON public.veto_chart_memory_attempts_v176(
  owner_user_id,anchor_id,attempted_at DESC);

-- The application uses append-only inserts, never silent rewrites.
-- Database superusers still control physical retention and backups.
CREATE FUNCTION public.veto_chart_memory_v176_immutable()
RETURNS trigger LANGUAGE plpgsql SET search_path=''
AS $v176_append_only$
BEGIN
 RAISE EXCEPTION 'V176_APPEND_ONLY_RECORD' USING ERRCODE='42501';
END
$v176_append_only$;
CREATE TRIGGER veto_chart_memory_decisions_v176_append_only
BEFORE UPDATE OR DELETE ON public.veto_chart_memory_decisions_v176
FOR EACH ROW EXECUTE FUNCTION public.veto_chart_memory_v176_immutable();
CREATE TRIGGER veto_chart_memory_marks_v176_append_only
BEFORE UPDATE OR DELETE ON public.veto_chart_memory_marks_v176
FOR EACH ROW EXECUTE FUNCTION public.veto_chart_memory_v176_immutable();
REVOKE ALL ON FUNCTION public.veto_chart_memory_v176_immutable()
 FROM PUBLIC,anon,authenticated;

ALTER TABLE public.veto_chart_memory_decisions_v176 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.veto_chart_memory_marks_v176 ENABLE ROW LEVEL SECURITY;

-- NO browser RLS policies: default-deny direct client access exactly like
-- existing veto_chart_prospective_receipts/outcomes. Verified Charts SSR
-- checks owner JWT and always applies owner_user_id filtering.\n\nREVOKE ALL ON TABLE public.veto_chart_memory_decisions_v176
 FROM PUBLIC,anon,authenticated;
REVOKE ALL ON TABLE public.veto_chart_memory_marks_v176
 FROM PUBLIC,anon,authenticated;
-- Only an isolated Charts SSR service-role client may record evidence.
GRANT SELECT,INSERT ON TABLE public.veto_chart_memory_decisions_v176
 TO service_role;
GRANT SELECT,INSERT ON TABLE public.veto_chart_memory_marks_v176
 TO service_role;

-- Explicit internal-only queue, invoked by server-side scheduler.
-- SECURITY INVOKER = uses the caller's real table privileges, not definer.
-- RPC has NO anon/authenticated EXECUTE grant. p_limit bounded [1,12].
CREATE FUNCTION public.veto_chart_memory_due_v176(p_limit integer DEFAULT 6)
RETURNS TABLE(owner_user_id uuid, signed_anchor jsonb)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path=''
AS $v176_due$
 SELECT d.owner_user_id,d.signed_anchor
 FROM public.veto_chart_memory_decisions_v176 AS d
 WHERE p_limit BETWEEN 1 AND 12
   AND d.expires_at_ms > (extract(epoch FROM now())*1000)::bigint
   AND d.recorded_at > now()-INTERVAL '14 days'
   AND EXISTS(
    SELECT 1
    FROM (VALUES (1),(6),(24)) AS h(n)
    WHERE d.reference_closed_at_ms+h.n*14400000
          <= (extract(epoch FROM now()-INTERVAL '5 minutes')*1000)::bigint
      AND NOT EXISTS(
        SELECT 1 FROM public.veto_chart_memory_marks_v176 AS m
        WHERE m.owner_user_id=d.owner_user_id AND m.anchor_id=d.anchor_id
          AND m.subsequent_closed_bars=h.n
      )
   )
 ORDER BY d.recorded_at ASC
 LIMIT GREATEST(0,LEAST(p_limit,12))
$v176_due$;
REVOKE ALL ON FUNCTION public.veto_chart_memory_due_v176(integer)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.veto_chart_memory_due_v176(integer)
 TO service_role;

COMMENT ON TABLE public.veto_chart_memory_decisions_v176 IS
 'VETO CHARTS ONLY: server-created prospective research decisions, NO TRADE authority, NOT exchange-signed and NO Paper attribution.';
COMMENT ON TABLE public.veto_chart_memory_marks_v176 IS
 'VETO CHARTS ONLY: subsequent CLOSED server-fetched price marks; NOT trade fills or realized PnL.';
COMMIT;

-- Required POST-REVIEW A/B test before enabling any code write flag:
-- 1. Owner A server API read -> A only; B server API read -> B only.
-- 2. anon/authenticated direct table SELECT -> denied (no RLS policy/grant).
-- 3. A/B client INSERT/UPDATE/DELETE -> denied. FK cannot be bypassed.
-- 4. service_role may INSERT but UPDATE/DELETE triggers must reject.
-- 5. unauthorized RPC veto_chart_memory_due_v176 -> denied.
-- 6. missing V176 flags -> zero DB writes by Charts SSR.
-- 7. Test deduplication, 1/6/24 chronological close, key rotation,
--    service-role secret isolation, and rollback/retention policy.
