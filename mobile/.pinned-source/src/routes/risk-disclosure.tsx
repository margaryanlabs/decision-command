import { createFileRoute } from "@tanstack/react-router";
import { VetoChartsLegalPage } from "@/components/charts/veto-charts-legal";

export const Route = createFileRoute("/risk-disclosure")({
  head: () => import.meta.env["VITE_VETO_CHARTS_PRODUCT_SITE"] === "true" ? {} : ({
    meta: [
      { title: "Financial Risk Disclosure — VETO Charts" },
      { name: "description", content: "Crypto and derivatives risk, data limitations, replay limits and non-advisory research." },
    ],
  }),
  component: () => <VetoChartsLegalPage kind="risk" />,
});
