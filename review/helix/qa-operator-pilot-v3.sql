-- VETO HELIX / Charts release QA only — operator-invited Paper pilot gate.
-- NOT a public membership or production migration. No schedule, no payment.
-- Applied only after QA review, never to the Intelligence DB.
CREATE TABLE IF NOT EXISTS public.vc_helix_qa_pilot_gate (
  id boolean PRIMARY KEY DEFAULT true CHECK(id=true),
  enabled boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.vc_helix_qa_pilot_gate(id,enabled)
  VALUES(true,false) ON CONFLICT(id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.vc_helix_qa_pilot_invites (
  owner_user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'APPROVED'
    CHECK(status IN ('APPROVED','CONSUMED','REVOKED')),
  operator_label text NOT NULL CHECK(char_length(operator_label) BETWEEN 3 AND 120),
  approved_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  run_id uuid UNIQUE REFERENCES public.vc_helix_paper_runs(id) ON DELETE RESTRICT,
  CONSTRAINT vc_helix_invite_expiry CHECK(expires_at>approved_at),
  CONSTRAINT vc_helix_invite_consumed_complete CHECK(
    status <> 'CONSUMED' OR (consumed_at IS NOT NULL AND run_id IS NOT NULL))
);

CREATE TABLE IF NOT EXISTS public.vc_helix_operator_actions (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  run_id uuid NOT NULL REFERENCES public.vc_helix_paper_runs(id) ON DELETE RESTRICT,
  owner_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  action text NOT NULL CHECK(action IN ('PAPER_RISK_HALT')),
  previous_status text NOT NULL,
  new_status text NOT NULL CHECK(new_status='RISK_HALTED'),
  reason text NOT NULL CHECK(char_length(reason) BETWEEN 8 AND 240),
  recorded_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS vc_helix_operator_owner_idx
  ON public.vc_helix_operator_actions(owner_user_id,recorded_at DESC);

ALTER TABLE public.vc_helix_qa_pilot_gate ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vc_helix_qa_pilot_invites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vc_helix_operator_actions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.vc_helix_qa_pilot_gate,
  public.vc_helix_qa_pilot_invites,public.vc_helix_operator_actions
  FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON public.vc_helix_qa_pilot_gate TO service_role;
GRANT SELECT,INSERT,UPDATE ON public.vc_helix_qa_pilot_invites TO service_role;
GRANT SELECT,INSERT ON public.vc_helix_operator_actions TO service_role;
GRANT SELECT ON public.vc_helix_operator_actions TO authenticated;
REVOKE ALL ON SEQUENCE public.vc_helix_operator_actions_id_seq
  FROM PUBLIC,anon,authenticated;
GRANT USAGE,SELECT ON SEQUENCE public.vc_helix_operator_actions_id_seq
  TO service_role;

DROP POLICY IF EXISTS vc_helix_operator_owner_read
  ON public.vc_helix_operator_actions;
CREATE POLICY vc_helix_operator_owner_read
  ON public.vc_helix_operator_actions FOR SELECT TO authenticated
  USING(owner_user_id=(SELECT auth.uid()));

-- Operator-only creation: requires an explicitly approved and unexpired
-- invite, verified email, and a separately enabled QA pilot switch.
-- Revalidates the total 12-run cap while holding a global transaction lock.
CREATE OR REPLACE FUNCTION public.vc_helix_paper_qa_pilot_start(
  p_owner uuid,p_symbol text,p_virtual_usd numeric
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
  g public.vc_helix_qa_pilot_gate%rowtype;
  v_invite public.vc_helix_qa_pilot_invites%rowtype;
  n integer;
  v_id uuid:=gen_random_uuid();
  v_at timestamptz:=clock_timestamp();
  v_ms bigint:=(extract(epoch FROM v_at)*1000)::bigint;
  v_symbol text:=pg_catalog.upper(pg_catalog.btrim(p_symbol));
  v_state jsonb;
BEGIN
  IF p_owner IS NULL OR v_symbol NOT IN ('BTC','ETH','SOL') OR
     p_virtual_usd IS NULL OR p_virtual_usd<100 OR p_virtual_usd>100000
  THEN RAISE EXCEPTION 'INVALID_HELIX_QA_PILOT_INPUT'; END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtext('HELIX_QA_PILOT_MEMBER_CAP'));
  SELECT * INTO g FROM public.vc_helix_qa_pilot_gate
    WHERE id=true FOR UPDATE;
  IF NOT FOUND OR g.enabled IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'HELIX_QA_PILOT_GATE_DISABLED'; END IF;
  IF NOT EXISTS (SELECT 1 FROM auth.users
    WHERE id=p_owner AND email_confirmed_at IS NOT NULL
    AND is_anonymous=false) THEN
    RAISE EXCEPTION 'HELIX_QA_OWNER_NOT_VERIFIED'; END IF;
  SELECT * INTO v_invite FROM public.vc_helix_qa_pilot_invites
    WHERE owner_user_id=p_owner FOR UPDATE;
  IF NOT FOUND OR v_invite.status<>'APPROVED' OR
     v_invite.expires_at<=v_at THEN
    RAISE EXCEPTION 'HELIX_QA_PILOT_INVITE_REQUIRED'; END IF;
  SELECT count(*) INTO n FROM public.vc_helix_paper_runs;
  IF n>=12 THEN RAISE EXCEPTION 'HELIX_QA_MAX_TWELVE_PILOTS'; END IF;
  IF EXISTS (SELECT 1 FROM public.vc_helix_paper_runs
    WHERE owner_user_id=p_owner) THEN
    RAISE EXCEPTION 'HELIX_QA_ONE_PILOT_PER_OWNER'; END IF;
  v_state:=pg_catalog.jsonb_build_object(
    'runId',v_id,'ownerId',p_owner,'symbol',v_symbol,
    'source','BINANCE_USDM_CAPTURED_BOOK','status','RUNNING',
    'initialUsd',p_virtual_usd,'balanceUsd',p_virtual_usd,
    'highWaterUsd',p_virtual_usd,'dayStartEquityUsd',p_virtual_usd,
    'dayUtc',floor(extract(epoch FROM v_at)/86400)::integer,
    'sequence',0,'lastTickAt',0,'lastEntryEvidenceAt',0,
    'lastFundingAt',0,'open',NULL);
  INSERT INTO public.vc_helix_paper_runs(
    id,owner_user_id,symbol,status,state_jsonb)
  VALUES(v_id,p_owner,v_symbol,'RUNNING',v_state);
  UPDATE public.vc_helix_qa_pilot_invites
    SET status='CONSUMED',consumed_at=v_at,run_id=v_id
    WHERE owner_user_id=p_owner;
  RETURN pg_catalog.jsonb_build_object('state','QA_PILOT_READY',
    'run_id',v_id,'symbol',v_symbol,'paper_only',true);
END
$$;
REVOKE ALL ON FUNCTION public.vc_helix_paper_qa_pilot_start(uuid,text,numeric)
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.vc_helix_paper_qa_pilot_start(uuid,text,numeric)
  TO service_role;

-- Service-only risk halt: lock the same run row as the CAS Paper writer.
-- This updates operator-control status (not a paper fill) and appends a
-- separate owner-visible operator action receipt.
-- A position remains paper-open until the next fresh protective observation.
CREATE OR REPLACE FUNCTION public.vc_helix_paper_qa_operator_halt(
  p_run_id uuid,p_reason text
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE r public.vc_helix_paper_runs%rowtype;
BEGIN
  IF p_run_id IS NULL OR p_reason IS NULL OR
     char_length(pg_catalog.btrim(p_reason)) NOT BETWEEN 8 AND 240
  THEN RAISE EXCEPTION 'INVALID_HELIX_HALT_REASON'; END IF;
  SELECT * INTO r FROM public.vc_helix_paper_runs
    WHERE id=p_run_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'HELIX_QA_RUN_NOT_FOUND'; END IF;
  IF r.status='RISK_HALTED' THEN
    RETURN jsonb_build_object('state','ALREADY_HALTED'); END IF;
  UPDATE public.vc_helix_paper_runs SET
    status='RISK_HALTED',
    state_jsonb=jsonb_set(r.state_jsonb,'{status}','"RISK_HALTED"'::jsonb),
    updated_at=clock_timestamp()
    WHERE id=r.id;
  INSERT INTO public.vc_helix_operator_actions(
    run_id,owner_user_id,action,previous_status,new_status,reason)
  VALUES(r.id,r.owner_user_id,'PAPER_RISK_HALT',r.status,
    'RISK_HALTED',pg_catalog.btrim(p_reason));
  RETURN pg_catalog.jsonb_build_object('state','RISK_HALTED',
    'paper_only',true);
END
$$;
REVOKE ALL ON FUNCTION public.vc_helix_paper_qa_operator_halt(uuid,text)
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.vc_helix_paper_qa_operator_halt(uuid,text)
  TO service_role;

-- SAFETY: gate starts DISABLED and there are zero invites.
-- Never enable in production; no API secret is stored, no cron is installed.
