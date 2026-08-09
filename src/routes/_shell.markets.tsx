import { createFileRoute } from "@tanstack/react-router";
import { LiveMarkets } from "@/components/markets/live-markets";

export const Route = createFileRoute("/_shell/markets")({
  head: () => ({
    meta: [
      { title: "Live Markets — Moneyset.pro" },
      { name: "description", content: "Live Hyperliquid market state normalized for Moneyset: price, volume, open interest and funding." },
      { property: "og:title", content: "Live Markets — Moneyset.pro" },
      { property: "og:description", content: "Live read-only market context powering Moneyset Decision Command." },
    ],
  }),
  component: LiveMarkets,
});
