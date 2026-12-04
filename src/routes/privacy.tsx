import { createFileRoute } from "@tanstack/react-router";
import { VetoChartsLegalPage } from "@/components/charts/veto-charts-legal";

export const Route = createFileRoute("/privacy")({
  head: () => import.meta.env["VITE_VETO_CHARTS_PRODUCT_SITE"] === "true" ? {} : ({
    meta: [
      { title: "Privacy Policy — VETO Charts" },
      { name: "description", content: "Browser-local data, market requests, optional analytics and privacy choices for VETO Charts." },
    ],
  }),
  component: () => <VetoChartsLegalPage kind="privacy" />,
});
