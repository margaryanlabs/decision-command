import { createFileRoute } from "@tanstack/react-router";
import { VetoChartsLegalPage } from "@/components/charts/veto-charts-legal";

export const Route = createFileRoute("/support")({
  head: () => ({
    meta: [
      { title: "Help & Contact — VETO Charts" },
      { name: "description", content: "VETO Charts market-source issues, privacy requests and technical support." },
    ],
  }),
  component: () => <VetoChartsLegalPage kind="support" />,
});
