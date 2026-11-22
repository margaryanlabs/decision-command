import { createFileRoute } from "@tanstack/react-router";
import { VetoChartsCommunity } from "@/components/charts/veto-charts-community";

export const Route = createFileRoute("/community")({
  head: () => import.meta.env["VITE_VETO_CHARTS_PRODUCT_SITE"] === "true" ? {} : ({
    meta: [
      { title: "VETO Community — Ideas, Research & Evidence" },
      {
        name: "description",
        content: "VETO Community is a bilingual research network for structured trading hypotheses, informed discussions and evidence-first review. Preview only.",
      },
    ],
  }),
  component: VetoChartsCommunity,
});
