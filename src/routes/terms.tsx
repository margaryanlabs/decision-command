import { createFileRoute } from "@tanstack/react-router";
import { VetoChartsLegalPage } from "@/components/charts/veto-charts-legal";

export const Route = createFileRoute("/terms")({
  head: () => import.meta.env["VITE_VETO_CHARTS_PRODUCT_SITE"] === "true" ? {} : ({
    meta: [
      { title: "Terms of Use — VETO Charts" },
      { name: "description", content: "Terms governing VETO Charts research and public product features." },
    ],
  }),
  component: () => <VetoChartsLegalPage kind="terms" />,
});
