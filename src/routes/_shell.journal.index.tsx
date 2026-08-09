import { createFileRoute } from "@tanstack/react-router";
import { LiveJournal } from "@/components/journal/live-journal";

export const Route = createFileRoute("/_shell/journal/")({
  head: () => ({
    meta: [
      { title: "Real Journal — Moneyset.pro" },
      { name: "description", content: "Read-only Hyperliquid execution journal with performance and behavioral analytics." },
      { property: "og:title", content: "Real Journal — Moneyset.pro" },
      { property: "og:description", content: "Execution history transformed into performance and behavioral intelligence." },
    ],
  }),
  component: LiveJournal,
});
