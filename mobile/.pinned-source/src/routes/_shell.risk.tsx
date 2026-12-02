import { createFileRoute } from "@tanstack/react-router";
import { RiskCenter } from "@/components/risk/risk-center";

export const Route = createFileRoute("/_shell/risk")({
  head: () => ({ meta: [
    { title: "Risk Gate — VETO" },
    { name: "description", content: "Portfolio concentration, correlation, leverage and behavioral risk inside the VETO decision system." },
    { property: "og:title", content: "Risk Gate — VETO" },
    { property: "og:description", content: "Portfolio and behavioral risk before the next decision." },
  ]}),
  component: RiskCenter,
});
