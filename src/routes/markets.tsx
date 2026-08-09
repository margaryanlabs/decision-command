import { createFileRoute } from "@tanstack/react-router";
import { LiveMarkets } from "@/components/markets/live-markets";

export const Route = createFileRoute("/markets")({
  head: () => ({
    meta: [
      { title: "Moneyset — Live Markets" },
      { name: "description", content: "Live normalized crypto market data powering Moneyset Decision Command." },
    ],
  }),
  component: LiveMarkets,
});
