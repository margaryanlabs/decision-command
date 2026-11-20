import { createFileRoute } from "@tanstack/react-router";
import { VetoChartsLegalPage } from "@/components/charts/veto-charts-legal";

export const Route = createFileRoute("/billing-policy")({
  head: () => ({ meta: [{ title: "Billing & Cancellation — VETO Charts" }] }),
  component: () => <VetoChartsLegalPage kind="billing" />,
});
