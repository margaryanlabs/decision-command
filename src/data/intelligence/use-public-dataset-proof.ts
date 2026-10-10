import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  parsePublicDatasetEvidence,
  type PublicCatalogEvidence,
  type PublicDatasetEvidence,
} from "@/domain/public-dataset-proof";

type FetchState = "LOADING" | "READY" | "UNAVAILABLE";
export function usePublicDatasetProof(): { evidence: PublicDatasetEvidence; state: FetchState } {
  const [evidence, setEvidence] = useState<PublicDatasetEvidence>(() => parsePublicDatasetEvidence([]));
  const [state, setState] = useState<FetchState>("LOADING");
  useEffect(() => {
    let active = true;
    const refresh = async () => {
      if (!supabase) {
        if (active) setState("UNAVAILABLE");
        return;
      }
      // This catalog has an explicit anon SELECT/RLS policy. Never query the
      // authenticated-only flywheel or private per-user positions here.
      const { data, error } = await supabase.from("veto_data_core_catalog")
        .select("component_id,implementation_state,data_rights_status,truth,updated_at")
        .in("component_id", ["clickhouse", "outcome-core", "multi-venue-streams"]);
      if (!active) return;
      if (error || !data) {
        setEvidence(parsePublicDatasetEvidence([]));
        setState("UNAVAILABLE");
      } else {
        setEvidence(parsePublicDatasetEvidence(data as PublicCatalogEvidence[]));
        setState("READY");
      }
    };
    void refresh();
    const timer = window.setInterval(() => void refresh(), 60_000);
    return () => { active = false; window.clearInterval(timer); };
  }, []);
  return { evidence, state };
}
