import { createFileRoute } from "@tanstack/react-router";
import { VetoChartsLegalPage } from "@/components/charts/veto-charts-legal";

export const Route = createFileRoute("/refund-policy")({
  head: () => ({ meta: [{ title: "Refund Policy — VETO Charts" }] }),
  component: () => <VetoChartsLegalPage kind="refund" />,
});
