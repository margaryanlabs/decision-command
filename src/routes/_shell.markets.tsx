import { createFileRoute } from "@tanstack/react-router";
import { LiveMarkets } from "@/components/markets/live-markets";

export const Route = createFileRoute("/_shell/markets")({
  head: () => ({ meta: [
    { title: "Live Markets — VETO" },
    { name: "description", content: "Live Hyperliquid market state normalized for VETO: price, volume, open interest, funding and decision context." },
    { property: "og:title", content: "Live Markets — VETO" },
    { property: "og:description", content: "Live read-only market context powering the VETO decision system." },
  ]}),
  component: LiveMarkets,
});
