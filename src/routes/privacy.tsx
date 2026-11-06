import { createFileRoute } from "@tanstack/react-router";
import { VetoChartsLegalPage } from "@/components/charts/veto-charts-legal";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy Policy — VETO Charts" },
      { name: "description", content: "Browser-local data, market requests, optional analytics and privacy choices for VETO Charts." },
    ],
  }),
  component: () => <VetoChartsLegalPage kind="privacy" />,
});
