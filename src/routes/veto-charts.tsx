import { createFileRoute } from "@tanstack/react-router";
import { VetoChartsExperience } from "@/components/charts/veto-charts-experience";

export const Route = createFileRoute("/veto-charts")({
  head: () => ({
    meta: [
      { title: "VETO Charts V11 — Institutional Intelligence Terminal" },
      {
        name: "description",
        content:
          "A focused, interactive market chart with explainable support and resistance, observed candles and auditable evidence exports.",
      },
    ],
  }),
  component: VetoChartsExperience,
});
