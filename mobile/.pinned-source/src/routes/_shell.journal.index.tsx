import { createFileRoute } from "@tanstack/react-router";
import { LiveJournal } from "@/components/journal/live-journal";

export const Route = createFileRoute("/_shell/journal/")({
  head: () => ({
    meta: [
      { title: "Consolidated Journal — VETO" },
      { name: "description", content: "Cross-venue read-only execution and P&L journal with decision attribution." },
      { property: "og:title", content: "Consolidated Journal — VETO" },
      { property: "og:description", content: "Execution history transformed into cross-venue performance and decision intelligence." },
    ],
  }),
  component: LiveJournal,
});
