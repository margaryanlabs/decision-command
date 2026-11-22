import { createFileRoute } from "@tanstack/react-router";
import { VetoChartsLegalPage } from "@/components/charts/veto-charts-legal";

export const Route = createFileRoute("/refund-policy")({
  head: () => import.meta.env["VITE_VETO_CHARTS_PRODUCT_SITE"] === "true" ? {} :
    { meta: [{ title: "Refund Policy — VETO Charts" }] },
  component: () => <VetoChartsLegalPage kind="refund" />,
});
