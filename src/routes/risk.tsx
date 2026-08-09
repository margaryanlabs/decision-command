import { createFileRoute } from "@tanstack/react-router";
import { RiskCenter } from "@/components/risk/risk-center";

export const Route = createFileRoute("/risk")({
  head: () => ({
    meta: [
      { title: "Risk Intelligence — Moneyset" },
      {
        name: "description",
        content: "Portfolio correlation, concentration and behavioral risk intelligence for Moneyset Decision Command.",
      },
    ],
  }),
  component: RiskCenter,
});
