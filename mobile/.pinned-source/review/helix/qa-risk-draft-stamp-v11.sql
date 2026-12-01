-- HELIX / Charts QA ONLY / V11 authoritative risk draft timestamp.
-- Owners may edit DRAFT settings; only PostgreSQL sets edited_at.
-- No scheduler, secrets, billing or Paper activation.
CREATE OR REPLACE FUNCTION public.vc_helix_qa_stamp_risk_draft()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 NEW.last_edited_at:=clock_timestamp();
 RETURN NEW;
END
$$;
REVOKE ALL ON FUNCTION public.vc_helix_qa_stamp_risk_draft()
 FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS vc_helix_risk_draft_server_timestamp
 ON public.vc_helix_paper_risk_drafts;
CREATE TRIGGER vc_helix_risk_draft_server_timestamp
 BEFORE INSERT OR UPDATE ON public.vc_helix_paper_risk_drafts
 FOR EACH ROW EXECUTE FUNCTION public.vc_helix_qa_stamp_risk_draft();
-- The timestamp becomes a server-side receipt of the draft version bound
-- by the operator. The snapshot itself remains immutable for its Paper run.
