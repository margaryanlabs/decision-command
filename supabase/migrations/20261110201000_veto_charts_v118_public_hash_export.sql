-- VETO Charts V118: public-only SHA-256 chain export for independent GitHub checkpoints.
-- This is a READ-ONLY, sanitized mirror of public observer chain headers.
-- It MUST NOT publish owner account rows or full trading payloads.
-- GitHub Actions will independently checkpoint this table, never service_role.
CREATE TABLE IF NOT EXISTS public.veto_chart_paper_public_hashes (
  run_id uuid NOT NULL,
  seq bigint NOT NULL CHECK(seq>0),
  strategy text NOT NULL,
  symbol text NOT NULL,
  event_slot timestamptz NOT NULL,
  event_hash text NOT NULL CHECK(event_hash ~ '^[0-9a-f]{64}$'),
  previous_hash text NOT NULL CHECK(previous_hash ~ '^[0-9a-f]{64}$'),
  execution_policy_hash text NOT NULL CHECK(execution_policy_hash ~ '^[0-9a-f]{64}$'),
  evaluator_source_tag text NULL CHECK(evaluator_source_tag IS NULL OR evaluator_source_tag ~ '^[0-9a-f]{12}$'),
  PRIMARY KEY(run_id,seq)
);
CREATE INDEX IF NOT EXISTS veto_chart_paper_public_hashes_ordered
  ON public.veto_chart_paper_public_hashes(run_id,seq DESC);
ALTER TABLE public.veto_chart_paper_public_hashes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.veto_chart_paper_public_hashes
  FROM PUBLIC,anon,authenticated;
GRANT SELECT ON TABLE public.veto_chart_paper_public_hashes TO anon,authenticated;
DROP POLICY IF EXISTS veto_chart_public_hashes_read ON public.veto_chart_paper_public_hashes;
CREATE POLICY veto_chart_public_hashes_read ON public.veto_chart_paper_public_hashes
  FOR SELECT TO anon,authenticated USING (true);

-- Trigger executes only on server-created audit rows; direct API writes denied.
CREATE OR REPLACE FUNCTION public.veto_chart_paper_public_hash_export()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path=''
AS $v118$
DECLARE
  v_strategy text;
  v_symbol text;
BEGIN
  SELECT strategy,symbol INTO v_strategy,v_symbol
  FROM public.veto_chart_paper_agents
  WHERE id=NEW.run_id AND public_observer=true;
  IF NOT FOUND THEN RETURN NEW; END IF;
  INSERT INTO public.veto_chart_paper_public_hashes (
    run_id,seq,strategy,symbol,event_slot,event_hash,previous_hash,
    execution_policy_hash,evaluator_source_tag
  ) VALUES (
    NEW.run_id,NEW.seq,v_strategy,v_symbol,NEW.event_slot,NEW.event_hash,
    NEW.previous_hash,NEW.execution_policy_hash,NEW.evaluator_source_tag
  );
  RETURN NEW;
END
$v118$;
REVOKE ALL ON FUNCTION public.veto_chart_paper_public_hash_export()
  FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS veto_chart_public_hashes_v118
  ON public.veto_chart_paper_audit_chain;
CREATE TRIGGER veto_chart_public_hashes_v118
AFTER INSERT ON public.veto_chart_paper_audit_chain FOR EACH ROW
EXECUTE FUNCTION public.veto_chart_paper_public_hash_export();

-- Prospective trigger + one-time copy of existing PUBLIC-only event hashes.
-- No existing audit-chain source rows or payload hashes are modified.
INSERT INTO public.veto_chart_paper_public_hashes
  (run_id,seq,strategy,symbol,event_slot,event_hash,previous_hash,
   execution_policy_hash,evaluator_source_tag)
SELECT a.run_id,a.seq,r.strategy,r.symbol,a.event_slot,a.event_hash,
       a.previous_hash,a.execution_policy_hash,a.evaluator_source_tag
FROM public.veto_chart_paper_audit_chain a
JOIN public.veto_chart_paper_agents r ON r.id=a.run_id
WHERE r.public_observer=true
ON CONFLICT (run_id,seq) DO NOTHING;

CREATE OR REPLACE VIEW public.veto_chart_paper_public_hash_heads
WITH (security_invoker=true)
AS
SELECT DISTINCT ON (run_id)
  run_id,seq,strategy,symbol,event_slot,event_hash,previous_hash,
  execution_policy_hash,evaluator_source_tag
FROM public.veto_chart_paper_public_hashes
ORDER BY run_id,seq DESC;
REVOKE ALL ON public.veto_chart_paper_public_hash_heads
  FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.veto_chart_paper_public_hash_heads
  TO anon,authenticated;
COMMENT ON TABLE public.veto_chart_paper_public_hashes
  IS 'V118 public-observer-only cryptographic headers. No personal accounts or raw trade payloads.';
COMMENT ON VIEW public.veto_chart_paper_public_hash_heads
  IS 'V118 read-only public heads for externally scheduled archival. Same DB source, not immutable.';
