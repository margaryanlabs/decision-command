import { createFileRoute } from "@tanstack/react-router";
import { RiskCenter } from "@/components/risk/risk-center";

export const Route = createFileRoute("/_shell/risk")({
  head: () => ({
    meta: [
      { title: "Risk Intelligence — Moneyset.pro" },
      { name: "description", content: "Portfolio correlation, concentration and behavioral risk intelligence in Moneyset." },
      { property: "og:title", content: "Risk Intelligence — Moneyset.pro" },
      { property: "og:description", content: "Portfolio and behavioral risk intelligence for Decision Command." },
    ],
  }),
  component: RiskCenter,
});
