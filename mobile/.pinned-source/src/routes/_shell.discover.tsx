import { createFileRoute } from "@tanstack/react-router";
import { MarketIntelligence } from "@/components/markets/market-intelligence";

export const Route = createFileRoute("/_shell/discover")({
  head: () => ({ meta: [
    { title: "Opportunity — VETO" },
    { name: "description", content: "Live momentum, liquidity, crowding and market microstructure intelligence inside VETO." },
    { property: "og:title", content: "Opportunity — VETO" },
    { property: "og:description", content: "Live candles, L2 depth and derivatives context transformed into VETO decision intelligence." },
  ]}),
  component: MarketIntelligence,
});
