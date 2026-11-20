import { createFileRoute } from "@tanstack/react-router";
import { VetoChartsExperience } from "@/components/charts/veto-charts-experience";

export const Route = createFileRoute("/veto-charts")({
  head: () => import.meta.env["VITE_VETO_CHARTS_PRODUCT_SITE"] === "true" ? {} : ({
    meta: [
      { title: "VETO Charts — Research & Paper Trading Terminal" },
      {
        name: "description",
        content:
          "A focused, interactive market chart with explainable support and resistance, observed candles and auditable evidence exports.",
      },
    ],
  }),
  component: VetoChartsExperience,
});
