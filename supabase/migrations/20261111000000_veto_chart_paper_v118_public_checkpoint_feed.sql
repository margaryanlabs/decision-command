-- VETO Charts V118: narrowly scoped PUBLIC checkpoint heads, no database credentials.
-- Only publicly observable Paper runs are represented here.
-- This feed contains no user profiles, private runs, ticks, fills, or wallet data.
-- GitHub Actions archives snapshots to a different service/repository branch.
-- Such GitHub copies are independently stored but NOT immutable/WORM.
CREATE TABLE IF NOT EXISTS public.veto_chart_paper_public_audit_heads (
  run_id uuid PRIMARY KEY REFERENCES public.veto_chart_paper_agents(id),
  strategy text NOT NULL,
  symbol text NOT NULL,
  seq bigint NOT NULL CHECK (seq > 0),
  head_hash text NOT NULL CHECK (head_hash ~ '^[a-f0-9]{64}$'),
  execution_policy_hash text NOT NULL CHECK (execution_policy_hash ~ '^[a-f0-9]{64}$'),
  evaluator_source_tag text CHECK (
    evaluator_source_tag IS NULL OR evaluator_source_tag ~ '^[a-f0-9]{12}$'),
  last_event_slot timestamptz NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp()
);
ALTER TABLE public.veto_chart_paper_public_audit_heads ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.veto_chart_paper_public_audit_heads
  FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.veto_chart_paper_public_audit_heads TO anon,authenticated;
DROP POLICY IF EXISTS veto_chart_paper_public_checkpoint_read
  ON public.veto_chart_paper_public_audit_heads;
CREATE POLICY veto_chart_paper_public_checkpoint_read
 ON public.veto_chart_paper_public_audit_heads FOR SELECT TO anon,authenticated
 USING (true);

CREATE OR REPLACE FUNCTION public.veto_chart_paper_v118_sync_head()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path=''
AS $v118_sync$
DECLARE
  v_strategy text;
  v_symbol text;
BEGIN
  SELECT strategy,symbol INTO v_strategy,v_symbol
  FROM public.veto_chart_paper_agents
  WHERE id=NEW.run_id AND public_observer=true;
  IF NOT FOUND THEN RETURN NEW; END IF;
  INSERT INTO public.veto_chart_paper_public_audit_heads
    (run_id,strategy,symbol,seq,head_hash,execution_policy_hash,
      evaluator_source_tag,last_event_slot,updated_at)
  VALUES
    (NEW.run_id,v_strategy,v_symbol,NEW.seq,NEW.event_hash,
      NEW.execution_policy_hash,NEW.evaluator_source_tag,NEW.event_slot,
      pg_catalog.clock_timestamp())
  ON CONFLICT (run_id) DO UPDATE SET
    strategy=EXCLUDED.strategy,
    symbol=EXCLUDED.symbol,
    seq=EXCLUDED.seq,
    head_hash=EXCLUDED.head_hash,
    execution_policy_hash=EXCLUDED.execution_policy_hash,
    evaluator_source_tag=EXCLUDED.evaluator_source_tag,
    last_event_slot=EXCLUDED.last_event_slot,
    updated_at=EXCLUDED.updated_at
  WHERE public.veto_chart_paper_public_audit_heads.seq<EXCLUDED.seq;
  RETURN NEW;
END
$v118_sync$;
REVOKE ALL ON FUNCTION public.veto_chart_paper_v118_sync_head()
  FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS veto_chart_paper_v118_public_head
  ON public.veto_chart_paper_audit_chain;
CREATE TRIGGER veto_chart_paper_v118_public_head AFTER INSERT
  ON public.veto_chart_paper_audit_chain FOR EACH ROW
  EXECUTE FUNCTION public.veto_chart_paper_v118_sync_head();

-- If an operator changes a public run into a private one, remove its
-- published checkpoint immediately. Privacy takes precedence over history.
CREATE OR REPLACE FUNCTION public.veto_chart_paper_v118_unpublish_private()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path=''
AS $v118_private$
BEGIN
  IF OLD.public_observer=true AND NEW.public_observer=false THEN
    DELETE FROM public.veto_chart_paper_public_audit_heads
      WHERE run_id=NEW.id;
  END IF;
  RETURN NEW;
END
$v118_private$;
REVOKE ALL ON FUNCTION public.veto_chart_paper_v118_unpublish_private()
  FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS veto_chart_paper_v118_unpublish
  ON public.veto_chart_paper_agents;
CREATE TRIGGER veto_chart_paper_v118_unpublish AFTER UPDATE OF public_observer
  ON public.veto_chart_paper_agents FOR EACH ROW
  EXECUTE FUNCTION public.veto_chart_paper_v118_unpublish_private();

-- Backfill ONLY current public heads. Does not alter historical audit-chain
-- records or certify pre-V117 paper events.
INSERT INTO public.veto_chart_paper_public_audit_heads
  (run_id,strategy,symbol,seq,head_hash,execution_policy_hash,
    evaluator_source_tag,last_event_slot)
SELECT DISTINCT ON (a.run_id)
  a.run_id,r.strategy,r.symbol,a.seq,a.event_hash,
  a.execution_policy_hash,a.evaluator_source_tag,a.event_slot
FROM public.veto_chart_paper_audit_chain a
JOIN public.veto_chart_paper_agents r
  ON r.id=a.run_id AND r.public_observer=true
ORDER BY a.run_id,a.seq DESC
ON CONFLICT (run_id) DO UPDATE SET
  strategy=EXCLUDED.strategy,symbol=EXCLUDED.symbol,seq=EXCLUDED.seq,
  head_hash=EXCLUDED.head_hash,
  execution_policy_hash=EXCLUDED.execution_policy_hash,
  evaluator_source_tag=EXCLUDED.evaluator_source_tag,
  last_event_slot=EXCLUDED.last_event_slot,
  updated_at=pg_catalog.clock_timestamp()
WHERE public.veto_chart_paper_public_audit_heads.seq<EXCLUDED.seq;

COMMENT ON TABLE public.veto_chart_paper_public_audit_heads
 IS 'Public Paper-only SHA256 heads for V118 remote checkpoints. Not immutable archival or proof of profit.';
