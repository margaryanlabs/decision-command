-- HELIX PRIVATE / QA-only owner-scoped RISK DRAFTS V9
-- Research settings, NOT an applied bot mandate. No trades or billing.
-- Charts release QA project only; never deploy to Charts production here.
CREATE TABLE IF NOT EXISTS public.vc_helix_paper_risk_drafts(
  owner_user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  protocol_version integer NOT NULL DEFAULT 1 CHECK(protocol_version=1),
  mode text NOT NULL DEFAULT 'BALANCED'
    CHECK(mode IN ('CAPITAL_GUARD','BALANCED','DYNAMIC')),
  risk_per_trade_pct numeric(6,3) NOT NULL DEFAULT 0.1
    CHECK(risk_per_trade_pct BETWEEN 0.01 AND 0.25),
  daily_stop_pct numeric(6,3) NOT NULL DEFAULT 1
    CHECK(daily_stop_pct BETWEEN 0.1 AND 1.5),
  gross_exposure_pct numeric(6,3) NOT NULL DEFAULT 12
    CHECK(gross_exposure_pct BETWEEN 1 AND 25),
  symbols text[] NOT NULL DEFAULT ARRAY['BTC','ETH','SOL']::text[]
    CHECK(cardinality(symbols) BETWEEN 1 AND 3
      AND symbols <@ ARRAY['BTC','ETH','SOL']::text[]
      AND cardinality(symbols)=
        (CASE WHEN array_position(symbols,'BTC') IS NULL THEN 0 ELSE 1 END
        +CASE WHEN array_position(symbols,'ETH') IS NULL THEN 0 ELSE 1 END
        +CASE WHEN array_position(symbols,'SOL') IS NULL THEN 0 ELSE 1 END)),
  direction text NOT NULL DEFAULT 'BOTH'
    CHECK(direction IN ('BOTH','LONG_ONLY','SHORT_ONLY')),
  status text NOT NULL DEFAULT 'DRAFT' CHECK(status='DRAFT'),
  server_enforced boolean NOT NULL DEFAULT false CHECK(server_enforced=false),
  last_edited_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT vc_helix_qa_profile_caps CHECK(
    (mode='CAPITAL_GUARD' AND risk_per_trade_pct<=0.05
      AND daily_stop_pct<=0.5 AND gross_exposure_pct<=5)
    OR (mode='BALANCED' AND risk_per_trade_pct<=0.10
      AND daily_stop_pct<=1 AND gross_exposure_pct<=12)
    OR (mode='DYNAMIC' AND risk_per_trade_pct<=0.25
      AND daily_stop_pct<=1.5 AND gross_exposure_pct<=25)
  )
);
ALTER TABLE public.vc_helix_paper_risk_drafts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.vc_helix_paper_risk_drafts
  FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON public.vc_helix_paper_risk_drafts TO authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.vc_helix_paper_risk_drafts TO service_role;
DROP POLICY IF EXISTS vc_helix_paper_risk_owner_read
  ON public.vc_helix_paper_risk_drafts;
CREATE POLICY vc_helix_paper_risk_owner_read
  ON public.vc_helix_paper_risk_drafts FOR SELECT TO authenticated
  USING(owner_user_id=(SELECT auth.uid()));
DROP POLICY IF EXISTS vc_helix_paper_risk_owner_create
  ON public.vc_helix_paper_risk_drafts;
CREATE POLICY vc_helix_paper_risk_owner_create
  ON public.vc_helix_paper_risk_drafts FOR INSERT TO authenticated
  WITH CHECK(owner_user_id=(SELECT auth.uid()));
DROP POLICY IF EXISTS vc_helix_paper_risk_owner_update
  ON public.vc_helix_paper_risk_drafts;
CREATE POLICY vc_helix_paper_risk_owner_update
  ON public.vc_helix_paper_risk_drafts FOR UPDATE TO authenticated
  USING(owner_user_id=(SELECT auth.uid()))
  WITH CHECK(owner_user_id=(SELECT auth.uid()));

-- Neither a saved draft nor an API request can turn an owner-controlled
-- setting into active trading. Activation requires a separate service-only
-- immutable risk snapshot bound to an approved Paper run.
