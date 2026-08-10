import { createFileRoute } from "@tanstack/react-router";
import { LiveMarkets } from "@/components/markets/live-markets";
import { MarketSafetyPanel } from "@/components/markets/market-safety-panel";

export const Route = createFileRoute("/_shell/markets")({
  head: () => ({ meta: [
    { title: "Market Safety & Live Markets — VETO" },
    { name: "description", content: "VETO live market fabric plus Python microstructure Market Safety, integrity, liquidity, crowding and liquidation risk." },
    { property: "og:title", content: "Market Safety & Live Markets — VETO" },
  ]}),
  component: MarketsPage,
});

function MarketsPage(){
  return <div className="space-y-5"><MarketSafetyPanel/><LiveMarkets/></div>;
}
