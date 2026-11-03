import { createFileRoute } from "@tanstack/react-router";
import { VetoChartsExperience } from "@/components/charts/veto-charts-experience";
export const Route = createFileRoute("/_shell/charts")({
  head: () => ({
    meta: [
      { title: "VETO Charts V10 — Hybrid Intelligence Workspace" },
      {
        name: "description",
        content:
          "Observed-candle analysis, explainable objects and point-in-time replay in one VETO workspace.",
      },
    ],
  }),
  component: VetoChartsExperience,
});
