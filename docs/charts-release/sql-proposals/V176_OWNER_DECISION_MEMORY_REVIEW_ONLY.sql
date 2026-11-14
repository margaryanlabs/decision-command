-- VETO CHARTS V176 — REVIEW ONLY. DO NOT APPLY WITHOUT A/B RLS + backup QA.
--
-- This is a future migration PROPOSAL, deliberately under docs/, not in
-- supabase/migrations/; no tool applies it to any real project.
--
-- Target ONLY Supabase Labs2 consumer Charts project:
-- https://zomtqhwbkzvgbaxfzxvs.supabase.co
-- NEVER the institutional Decision Command project or its credentials.
--
-- THREE APPEND-ONLY EVIDENCE TABLES + ONE MUTABLE SSR LEASE TABLE:
--   server-issued, owner-bound V175 original research anchor (incl NO_TRADE)
--   independently server-fetched subsequent CLOSED price marks (1,6,24 × 4h)
--   independent source-attempt queue fairness/retry journal
--   service-only 3-minute atomic distributed job reservations (NOT evidence)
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
  -- First registration must be contemporaneous with server issuance.
  -- An old signed JSON may be reviewed later, but never retroactively
  -- introduced into a prospective performance cohort.
  recorded_at timestamptz NOT NULL DEFAULT now()
    CHECK(recorded_at BETWEEN
      to_timestamp(issuer_at_ms/1000.0)-INTERVAL '2 minutes'
      AND to_timestamp(issuer_at_ms/1000.0)+INTERVAL '2 minutes'),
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
  lease_token uuid NULL,
  CHECK(
    (collection_mode='SCHEDULED_SERVER_SWEEP' AND lease_token IS NOT NULL)
    OR (collection_mode='USER_REQUESTED_NOT_CONTINUOUS' AND lease_token IS NULL)
  ),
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
  reason text NOT NULL CHECK(reason ~ '^[A-Z_]{3,80}
    REFERENCES public.veto_chart_memory_decisions_v176(owner_user_id,anchor_id)
    ON UPDATE RESTRICT ON DELETE RESTRICT
);
CREATE INDEX veto_chart_memory_attempts_v176_fairness
 ON public.veto_chart_memory_attempts_v176(
  owner_user_id,anchor_id,attempted_at DESC);

-- NOT evidence: this tiny MUTABLE, service-only operational lease table
-- prevents two SSR replicas claiming the same owner decision at once.
-- Claims expire after 3 minutes; immutable source/PnL records never update.
CREATE TABLE public.veto_chart_memory_leases_v176(
  owner_user_id uuid NOT NULL,
  anchor_id text NOT NULL,
  lease_token uuid NOT NULL,
  leased_at timestamptz NOT NULL,
  lease_expires_at timestamptz NOT NULL,
  PRIMARY KEY(owner_user_id,anchor_id),
  FOREIGN KEY(owner_user_id,anchor_id)
    REFERENCES public.veto_chart_memory_decisions_v176(owner_user_id,anchor_id)
    ON UPDATE RESTRICT ON DELETE RESTRICT,
  CHECK(lease_expires_at>leased_at),
  CHECK(lease_expires_at<=leased_at+INTERVAL '3 minutes')
);
CREATE INDEX veto_chart_memory_leases_v176_expiry
 ON public.veto_chart_memory_leases_v176(lease_expires_at);

-- Independent database consistency gate for future candle marks.
-- The Charts SSR validates the HMAC/source first; this trigger prevents a
-- server programming error from assigning a false 4h horizon, owner,
-- reference price or prospective timestamp to an otherwise valid mark.
-- Executes with caller privileges; only server roles may INSERT.
CREATE FUNCTION public.veto_chart_memory_v176_validate_mark()
RETURNS trigger LANGUAGE plpgsql SET search_path=''
AS $v176_valid_mark$
DECLARE
  origin_closed_ms bigint;
  origin_issued_ms bigint;
  origin_reference_close numeric(38,12);
  expected_move numeric;
  active_lease uuid;
BEGIN
  IF NEW.collection_mode='SCHEDULED_SERVER_SWEEP' THEN
    SELECT l.lease_token INTO active_lease
    FROM public.veto_chart_memory_leases_v176 AS l
    WHERE l.owner_user_id=NEW.owner_user_id
      AND l.anchor_id=NEW.anchor_id
      AND l.lease_expires_at>clock_timestamp();
    IF NOT FOUND OR active_lease IS DISTINCT FROM NEW.lease_token THEN
      RAISE EXCEPTION 'V176_STALE_SOURCE_LEASE'
        USING ERRCODE='42501';
    END IF;
  END IF;
  SELECT d.reference_closed_at_ms,d.issuer_at_ms,d.reference_close
    INTO origin_closed_ms,origin_issued_ms,origin_reference_close
  FROM public.veto_chart_memory_decisions_v176 AS d
  WHERE d.owner_user_id=NEW.owner_user_id
    AND d.anchor_id=NEW.anchor_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'V176_PROSPECTIVE_DECISION_MISSING'
      USING ERRCODE='23503';
  END IF;
  IF NEW.source_closed_at_ms <>
       origin_closed_ms+NEW.subsequent_closed_bars*14400000
    OR NEW.source_closed_at_ms<=origin_issued_ms
    OR NEW.source_fetched_at_ms<NEW.source_closed_at_ms
    OR NEW.source_fetched_at_ms>
        (extract(epoch FROM now()+INTERVAL '5 minutes')*1000)::bigint
  THEN
    RAISE EXCEPTION 'V176_INVALID_CLOSED_SOURCE_CLOCK'
      USING ERRCODE='23514';
  END IF;
  -- Reported percentage is PRICE change only, never trade PnL.
  -- Tolerance 0.000001% handles JS-vs-numeric rounding.
  expected_move:=(NEW.source_close/origin_reference_close-1)*100;
  IF abs(NEW.price_move_pct-expected_move)>0.000001 THEN
    RAISE EXCEPTION 'V176_INCONSISTENT_PRICE_MOVE'
      USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END
$v176_valid_mark$;
CREATE TRIGGER veto_chart_memory_marks_v176_validate
BEFORE INSERT ON public.veto_chart_memory_marks_v176
FOR EACH ROW EXECUTE FUNCTION public.veto_chart_memory_v176_validate_mark();
REVOKE ALL ON FUNCTION public.veto_chart_memory_v176_validate_mark()
 FROM PUBLIC,anon,authenticated;

-- A stale process must never impose a new 60-minute retry cooldown.
CREATE FUNCTION public.veto_chart_memory_v176_validate_attempt()
RETURNS trigger LANGUAGE plpgsql SET search_path=''
AS $v176_valid_attempt$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.veto_chart_memory_leases_v176 AS l
    WHERE l.owner_user_id=NEW.owner_user_id
      AND l.anchor_id=NEW.anchor_id
      AND l.lease_token=NEW.lease_token
      AND l.lease_expires_at>clock_timestamp()
  ) THEN
    RAISE EXCEPTION 'V176_STALE_ATTEMPT_LEASE'
      USING ERRCODE='42501';
  END IF;
  RETURN NEW;
END
$v176_valid_attempt$;
CREATE TRIGGER veto_chart_memory_attempts_v176_validate
BEFORE INSERT ON public.veto_chart_memory_attempts_v176
FOR EACH ROW EXECUTE FUNCTION public.veto_chart_memory_v176_validate_attempt();
REVOKE ALL ON FUNCTION public.veto_chart_memory_v176_validate_attempt()
 FROM PUBLIC,anon,authenticated;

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
ALTER TABLE public.veto_chart_memory_leases_v176 ENABLE ROW LEVEL SECURITY;

-- NO browser RLS policies: default-deny direct client access exactly like
-- existing veto_chart_prospective_receipts/outcomes. Verified Charts SSR
-- checks owner JWT and always applies owner_user_id filtering.

REVOKE ALL ON TABLE public.veto_chart_memory_decisions_v176
 FROM PUBLIC,anon,authenticated;
REVOKE ALL ON TABLE public.veto_chart_memory_marks_v176
 FROM PUBLIC,anon,authenticated;
REVOKE ALL ON TABLE public.veto_chart_memory_attempts_v176
 FROM PUBLIC,anon,authenticated;
REVOKE ALL ON TABLE public.veto_chart_memory_leases_v176
 FROM PUBLIC,anon,authenticated;
-- Only an isolated Charts SSR service-role client may record evidence.
GRANT SELECT,INSERT ON TABLE public.veto_chart_memory_decisions_v176
 TO service_role;
GRANT SELECT,INSERT ON TABLE public.veto_chart_memory_marks_v176
 TO service_role;
GRANT SELECT,INSERT ON TABLE public.veto_chart_memory_attempts_v176
 TO service_role;
-- Operational leases alone may be renewed by the privileged service.
-- Service_role never acquires UPDATE on immutable decisions/marks/attempts.
GRANT SELECT,INSERT,UPDATE ON TABLE public.veto_chart_memory_leases_v176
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

-- Exclusive durable 3-minute claim of due anchors across SSR replicas.
-- An atomic INSERT/ON CONFLICT UPDATE is the serialization boundary;
-- an unexpired claim cannot be returned to a second worker.
-- The old veto_chart_memory_due_v176 remains private read-only QA utility,
-- but automated sweeps MUST call this claiming RPC instead.
CREATE FUNCTION public.veto_chart_memory_claim_due_v176(p_limit integer DEFAULT 6)
RETURNS TABLE(
 owner_user_id uuid,signed_anchor jsonb,
 lease_token uuid,lease_expires_at_ms bigint
)
LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path=''
AS $v176_claim$
 WITH eligible AS MATERIALIZED (
  SELECT d.owner_user_id,d.anchor_id,d.signed_anchor,d.recorded_at
  FROM public.veto_chart_memory_decisions_v176 AS d
  WHERE p_limit BETWEEN 1 AND 6
    AND d.expires_at_ms > (extract(epoch FROM now())*1000)::bigint
    AND d.recorded_at > now()-INTERVAL '14 days'
    AND EXISTS(
      SELECT 1 FROM (VALUES (1),(6),(24)) AS h(n)
      WHERE d.reference_closed_at_ms+h.n*14400000
            <= (extract(epoch FROM now()-INTERVAL '5 minutes')*1000)::bigint
        AND NOT EXISTS(
          SELECT 1 FROM public.veto_chart_memory_marks_v176 AS m
          WHERE m.owner_user_id=d.owner_user_id AND m.anchor_id=d.anchor_id
            AND m.subsequent_closed_bars=h.n
        )
    )
    AND NOT EXISTS(
      SELECT 1 FROM public.veto_chart_memory_attempts_v176 AS a
      WHERE a.owner_user_id=d.owner_user_id AND a.anchor_id=d.anchor_id
        AND a.attempted_at > now()-INTERVAL '60 minutes'
    )
    AND NOT EXISTS(
      SELECT 1 FROM public.veto_chart_memory_leases_v176 AS l
      WHERE l.owner_user_id=d.owner_user_id AND l.anchor_id=d.anchor_id
        AND l.lease_expires_at>now()
    )
  ORDER BY d.recorded_at ASC
  LIMIT LEAST(p_limit,6)
 ), claimed AS (
  INSERT INTO public.veto_chart_memory_leases_v176
   (owner_user_id,anchor_id,lease_token,leased_at,lease_expires_at)
  SELECT e.owner_user_id,e.anchor_id,gen_random_uuid(),
         now(),now()+INTERVAL '3 minutes'
  FROM eligible AS e
  WHERE true
  ORDER BY e.recorded_at
  ON CONFLICT(owner_user_id,anchor_id)
  DO UPDATE SET lease_token=EXCLUDED.lease_token,
                leased_at=EXCLUDED.leased_at,
                lease_expires_at=EXCLUDED.lease_expires_at
  WHERE public.veto_chart_memory_leases_v176.lease_expires_at<=now()
  RETURNING owner_user_id,anchor_id,lease_token,lease_expires_at
 )
 SELECT c.owner_user_id,e.signed_anchor,c.lease_token,
        (extract(epoch FROM c.lease_expires_at)*1000)::bigint
 FROM claimed AS c JOIN eligible AS e
   ON e.owner_user_id=c.owner_user_id AND e.anchor_id=c.anchor_id
$v176_claim$;
REVOKE ALL ON FUNCTION public.veto_chart_memory_claim_due_v176(integer)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.veto_chart_memory_claim_due_v176(integer)
 TO service_role;


COMMENT ON TABLE public.veto_chart_memory_decisions_v176 IS
 'VETO CHARTS ONLY: server-created prospective research decisions, NO TRADE authority, NOT exchange-signed and NO Paper attribution.';
COMMENT ON TABLE public.veto_chart_memory_marks_v176 IS
 'VETO CHARTS ONLY: subsequent CLOSED server-fetched price marks; NOT trade fills or realized PnL.';
COMMENT ON TABLE public.veto_chart_memory_attempts_v176 IS
 'VETO CHARTS ONLY: bounded automatic source recheck attempts; NOT strategy performance, fills or PnL.';
COMMENT ON TABLE public.veto_chart_memory_leases_v176 IS
 'VETO CHARTS ONLY: mutable operational 3-minute SSR claim, not evidence or a trade.';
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
  lease_token uuid NOT NULL,
  FOREIGN KEY(owner_user_id,anchor_id)
    REFERENCES public.veto_chart_memory_decisions_v176(owner_user_id,anchor_id)
    ON UPDATE RESTRICT ON DELETE RESTRICT
);
CREATE INDEX veto_chart_memory_attempts_v176_fairness
 ON public.veto_chart_memory_attempts_v176(
  owner_user_id,anchor_id,attempted_at DESC);

-- NOT evidence: this tiny MUTABLE, service-only operational lease table
-- prevents two SSR replicas claiming the same owner decision at once.
-- Claims expire after 3 minutes; immutable source/PnL records never update.
CREATE TABLE public.veto_chart_memory_leases_v176(
  owner_user_id uuid NOT NULL,
  anchor_id text NOT NULL,
  lease_token uuid NOT NULL,
  leased_at timestamptz NOT NULL,
  lease_expires_at timestamptz NOT NULL,
  PRIMARY KEY(owner_user_id,anchor_id),
  FOREIGN KEY(owner_user_id,anchor_id)
    REFERENCES public.veto_chart_memory_decisions_v176(owner_user_id,anchor_id)
    ON UPDATE RESTRICT ON DELETE RESTRICT,
  CHECK(lease_expires_at>leased_at),
  CHECK(lease_expires_at<=leased_at+INTERVAL '3 minutes')
);
CREATE INDEX veto_chart_memory_leases_v176_expiry
 ON public.veto_chart_memory_leases_v176(lease_expires_at);

-- Independent database consistency gate for future candle marks.
-- The Charts SSR validates the HMAC/source first; this trigger prevents a
-- server programming error from assigning a false 4h horizon, owner,
-- reference price or prospective timestamp to an otherwise valid mark.
-- Executes with caller privileges; only server roles may INSERT.
CREATE FUNCTION public.veto_chart_memory_v176_validate_mark()
RETURNS trigger LANGUAGE plpgsql SET search_path=''
AS $v176_valid_mark$
DECLARE
  origin_closed_ms bigint;
  origin_issued_ms bigint;
  origin_reference_close numeric(38,12);
  expected_move numeric;
BEGIN
  SELECT d.reference_closed_at_ms,d.issuer_at_ms,d.reference_close
    INTO origin_closed_ms,origin_issued_ms,origin_reference_close
  FROM public.veto_chart_memory_decisions_v176 AS d
  WHERE d.owner_user_id=NEW.owner_user_id
    AND d.anchor_id=NEW.anchor_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'V176_PROSPECTIVE_DECISION_MISSING'
      USING ERRCODE='23503';
  END IF;
  IF NEW.source_closed_at_ms <>
       origin_closed_ms+NEW.subsequent_closed_bars*14400000
    OR NEW.source_closed_at_ms<=origin_issued_ms
    OR NEW.source_fetched_at_ms<NEW.source_closed_at_ms
    OR NEW.source_fetched_at_ms>
        (extract(epoch FROM now()+INTERVAL '5 minutes')*1000)::bigint
  THEN
    RAISE EXCEPTION 'V176_INVALID_CLOSED_SOURCE_CLOCK'
      USING ERRCODE='23514';
  END IF;
  -- Reported percentage is PRICE change only, never trade PnL.
  -- Tolerance 0.000001% handles JS-vs-numeric rounding.
  expected_move:=(NEW.source_close/origin_reference_close-1)*100;
  IF abs(NEW.price_move_pct-expected_move)>0.000001 THEN
    RAISE EXCEPTION 'V176_INCONSISTENT_PRICE_MOVE'
      USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END
$v176_valid_mark$;
CREATE TRIGGER veto_chart_memory_marks_v176_validate
BEFORE INSERT ON public.veto_chart_memory_marks_v176
FOR EACH ROW EXECUTE FUNCTION public.veto_chart_memory_v176_validate_mark();
REVOKE ALL ON FUNCTION public.veto_chart_memory_v176_validate_mark()
 FROM PUBLIC,anon,authenticated;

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
ALTER TABLE public.veto_chart_memory_leases_v176 ENABLE ROW LEVEL SECURITY;

-- NO browser RLS policies: default-deny direct client access exactly like
-- existing veto_chart_prospective_receipts/outcomes. Verified Charts SSR
-- checks owner JWT and always applies owner_user_id filtering.

REVOKE ALL ON TABLE public.veto_chart_memory_decisions_v176
 FROM PUBLIC,anon,authenticated;
REVOKE ALL ON TABLE public.veto_chart_memory_marks_v176
 FROM PUBLIC,anon,authenticated;
REVOKE ALL ON TABLE public.veto_chart_memory_attempts_v176
 FROM PUBLIC,anon,authenticated;
REVOKE ALL ON TABLE public.veto_chart_memory_leases_v176
 FROM PUBLIC,anon,authenticated;
-- Only an isolated Charts SSR service-role client may record evidence.
GRANT SELECT,INSERT ON TABLE public.veto_chart_memory_decisions_v176
 TO service_role;
GRANT SELECT,INSERT ON TABLE public.veto_chart_memory_marks_v176
 TO service_role;
GRANT SELECT,INSERT ON TABLE public.veto_chart_memory_attempts_v176
 TO service_role;
-- Operational leases alone may be renewed by the privileged service.
-- Service_role never acquires UPDATE on immutable decisions/marks/attempts.
GRANT SELECT,INSERT,UPDATE ON TABLE public.veto_chart_memory_leases_v176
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

-- Exclusive durable 3-minute claim of due anchors across SSR replicas.
-- An atomic INSERT/ON CONFLICT UPDATE is the serialization boundary;
-- an unexpired claim cannot be returned to a second worker.
-- The old veto_chart_memory_due_v176 remains private read-only QA utility,
-- but automated sweeps MUST call this claiming RPC instead.
CREATE FUNCTION public.veto_chart_memory_claim_due_v176(p_limit integer DEFAULT 6)
RETURNS TABLE(
 owner_user_id uuid,signed_anchor jsonb,
 lease_token uuid,lease_expires_at_ms bigint
)
LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path=''
AS $v176_claim$
 WITH eligible AS MATERIALIZED (
  SELECT d.owner_user_id,d.anchor_id,d.signed_anchor,d.recorded_at
  FROM public.veto_chart_memory_decisions_v176 AS d
  WHERE p_limit BETWEEN 1 AND 6
    AND d.expires_at_ms > (extract(epoch FROM now())*1000)::bigint
    AND d.recorded_at > now()-INTERVAL '14 days'
    AND EXISTS(
      SELECT 1 FROM (VALUES (1),(6),(24)) AS h(n)
      WHERE d.reference_closed_at_ms+h.n*14400000
            <= (extract(epoch FROM now()-INTERVAL '5 minutes')*1000)::bigint
        AND NOT EXISTS(
          SELECT 1 FROM public.veto_chart_memory_marks_v176 AS m
          WHERE m.owner_user_id=d.owner_user_id AND m.anchor_id=d.anchor_id
            AND m.subsequent_closed_bars=h.n
        )
    )
    AND NOT EXISTS(
      SELECT 1 FROM public.veto_chart_memory_attempts_v176 AS a
      WHERE a.owner_user_id=d.owner_user_id AND a.anchor_id=d.anchor_id
        AND a.attempted_at > now()-INTERVAL '60 minutes'
    )
    AND NOT EXISTS(
      SELECT 1 FROM public.veto_chart_memory_leases_v176 AS l
      WHERE l.owner_user_id=d.owner_user_id AND l.anchor_id=d.anchor_id
        AND l.lease_expires_at>now()
    )
  ORDER BY d.recorded_at ASC
  LIMIT LEAST(p_limit,6)
 ), claimed AS (
  INSERT INTO public.veto_chart_memory_leases_v176
   (owner_user_id,anchor_id,lease_token,leased_at,lease_expires_at)
  SELECT e.owner_user_id,e.anchor_id,gen_random_uuid(),
         now(),now()+INTERVAL '3 minutes'
  FROM eligible AS e
  WHERE true
  ORDER BY e.recorded_at
  ON CONFLICT(owner_user_id,anchor_id)
  DO UPDATE SET lease_token=EXCLUDED.lease_token,
                leased_at=EXCLUDED.leased_at,
                lease_expires_at=EXCLUDED.lease_expires_at
  WHERE public.veto_chart_memory_leases_v176.lease_expires_at<=now()
  RETURNING owner_user_id,anchor_id,lease_token,lease_expires_at
 )
 SELECT c.owner_user_id,e.signed_anchor,c.lease_token,
        (extract(epoch FROM c.lease_expires_at)*1000)::bigint
 FROM claimed AS c JOIN eligible AS e
   ON e.owner_user_id=c.owner_user_id AND e.anchor_id=c.anchor_id
$v176_claim$;
REVOKE ALL ON FUNCTION public.veto_chart_memory_claim_due_v176(integer)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.veto_chart_memory_claim_due_v176(integer)
 TO service_role;


COMMENT ON TABLE public.veto_chart_memory_decisions_v176 IS
 'VETO CHARTS ONLY: server-created prospective research decisions, NO TRADE authority, NOT exchange-signed and NO Paper attribution.';
COMMENT ON TABLE public.veto_chart_memory_marks_v176 IS
 'VETO CHARTS ONLY: subsequent CLOSED server-fetched price marks; NOT trade fills or realized PnL.';
COMMENT ON TABLE public.veto_chart_memory_attempts_v176 IS
 'VETO CHARTS ONLY: bounded automatic source recheck attempts; NOT strategy performance, fills or PnL.';
COMMENT ON TABLE public.veto_chart_memory_leases_v176 IS
 'VETO CHARTS ONLY: mutable operational 3-minute SSR claim, not evidence or a trade.';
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
