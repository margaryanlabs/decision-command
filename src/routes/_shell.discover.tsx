import { createFileRoute } from "@tanstack/react-router";
import { MarketIntelligence } from "@/components/markets/market-intelligence";

export const Route = createFileRoute("/_shell/discover")({
  head: () => ({
    meta: [
      { title: "Discover — Moneyset.pro" },
      { name: "description", content: "Live momentum, liquidity, crowding and market microstructure intelligence." },
      { property: "og:title", content: "Discover — Moneyset.pro" },
      { property: "og:description", content: "Live candles, L2 depth and derivatives context transformed into Moneyset execution intelligence." },
    ],
  }),
  component: MarketIntelligence,
});
