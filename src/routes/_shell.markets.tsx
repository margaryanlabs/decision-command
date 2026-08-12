import { createFileRoute } from "@tanstack/react-router";
import { LiveMarkets } from "@/components/markets/live-markets";
import { MarketSafetyPanel } from "@/components/markets/market-safety-panel";
import { MarketStateStrip } from "@/components/markets/market-state-strip";
import { MarketStateHistoryPanel } from "@/components/markets/market-state-history-panel";
import { VenueHealthIncidents } from "@/components/markets/venue-health-incidents";

export const Route = createFileRoute("/_shell/markets")({
  head: () => ({ meta: [
    { title: "Market State & Safety — VETO" },
    { name: "description", content: "VETO hysteretic Market State, transition history, venue reliability memory, confidence, data quality, feed integrity and live microstructure Market Safety." },
    { property: "og:title", content: "Market State & Safety — VETO" },
  ]}),
  component: MarketsPage,
});

function MarketsPage(){
  return <div className="space-y-5"><MarketStateStrip/><MarketStateHistoryPanel/><VenueHealthIncidents/><MarketSafetyPanel/><LiveMarkets/></div>;
}
