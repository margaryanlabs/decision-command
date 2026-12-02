import { useEffect, useState } from "react";
import { supabase, supabaseConfigured } from "@/lib/supabase";
import type { CatalogRow, FlywheelStatus } from "@/data/intelligence/veto-network";

type TransportState = "CONNECTING" | "LIVE" | "SCHEMA_PENDING" | "AUTH_REQUIRED" | "NOT_CONFIGURED";

export function useDecisionNetwork() {
  const [catalog, setCatalog] = useState<CatalogRow[]>([]);
  const [flywheel, setFlywheel] = useState<FlywheelStatus | null>(null);
  const [catalogStatus, setCatalogStatus] = useState<TransportState>(
    supabaseConfigured ? "CONNECTING" : "NOT_CONFIGURED",
  );
  const [flywheelStatus, setFlywheelStatus] = useState<TransportState>(
    supabaseConfigured ? "CONNECTING" : "NOT_CONFIGURED",
  );

  useEffect(() => {
    const client = supabase;
    if (!client) return;
    let active = true;

    const refresh = async () => {
      const [catalogResult, sessionResult] = await Promise.all([
        client.from("veto_data_core_catalog").select("*").order("layer"),
        client.auth.getSession(),
      ]);
      if (!active) return;
      if (catalogResult.error) {
        setCatalogStatus("SCHEMA_PENDING");
      } else {
        setCatalog((catalogResult.data ?? []) as CatalogRow[]);
        setCatalogStatus("LIVE");
      }

      if (!sessionResult.data.session) {
        setFlywheel(null);
        setFlywheelStatus("AUTH_REQUIRED");
        return;
      }
      const result = await client
        .from("veto_dataset_flywheel_status")
        .select("*")
        .eq("singleton", true)
        .maybeSingle();
      if (!active) return;
      if (result.error) {
        setFlywheelStatus("SCHEMA_PENDING");
      } else {
        setFlywheel((result.data as FlywheelStatus | null) ?? null);
        setFlywheelStatus("LIVE");
      }
    };

    void refresh();
    const timer = window.setInterval(() => void refresh(), 30_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  return { catalog, flywheel, catalogStatus, flywheelStatus };
}
