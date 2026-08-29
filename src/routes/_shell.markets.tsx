import { createFileRoute } from "@tanstack/react-router";
import { Activity, DatabaseZap, Radar, ShieldCheck } from "lucide-react";
import { Tag } from "@/components/shared/primitives";
import { LiveMarkets } from "@/components/markets/live-markets";
import { MarketSafetyPanel } from "@/components/markets/market-safety-panel";
import { MarketStateStrip } from "@/components/markets/market-state-strip";
import { MarketStateHistoryPanel } from "@/components/markets/market-state-history-panel";
import { VenueHealthIncidents } from "@/components/markets/venue-health-incidents";
import { VenueReliabilityMatrix } from "@/components/markets/venue-reliability-matrix";
import { VenueReliabilityHistory } from "@/components/markets/venue-reliability-history";
import { DependencyStatusCallout } from "@/components/system/dependency-status-callout";
import { useMarketSafety } from "@/data/intelligence/use-market-safety";
import { useLiveMarkets } from "@/data/market/use-live-markets";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/_shell/markets")({
  head: () => ({ meta: [
    { title: "Market State & Safety — VETO" },
    { name: "description", content: "VETO hysteretic Market State, venue reliability history and current matrix, incident memory, confidence, data quality, feed integrity and live microstructure Market Safety." },
    { property: "og:title", content: "Market State & Safety — VETO" },
  ]}),
  component: MarketsPage,
});

function MarketsPage(){
  const { locale } = useI18n();
  const ru = locale === "ru";
  const safety = useMarketSafety();
  const publicMarkets = useLiveMarkets();
  const showSafetyDiagnostic = safety.runtime === "LIVE" && safety.reasonCode !== "MARKET_SAFETY_FRESH";
  return <div className="space-y-4">
    <section className="veto-command-hero p-5 md:p-7">
      <div className="relative z-[1] grid gap-7 xl:grid-cols-[1fr_360px] xl:items-end">
        <div>
          <div className="veto-eyebrow">VETO / MARKET INTELLIGENCE</div>
          <h1 className="veto-section-title mt-5 max-w-4xl text-4xl font-semibold md:text-5xl">
            {ru ? "Сначала проверь, можно ли доверять рынку. Потом интерпретируй сигнал." : "First decide whether the market can be trusted. Then interpret the signal."}
          </h1>
          <p className="mt-5 max-w-3xl text-sm leading-6 text-muted-foreground">
            {ru ? "State, microstructure, venue reliability и incident memory собраны в один слой наблюдения. VETO отделяет рыночный риск от риска самих данных." : "State, microstructure, venue reliability and incident memory live in one observation layer. VETO separates market risk from the risk of the data itself."}
          </p>
          <div className="mt-6 flex flex-wrap gap-2"><Tag tone="pos">READ ONLY</Tag><Tag tone="info">CROSS-VENUE</Tag><Tag tone="neutral">FAIL CLOSED</Tag><Tag tone={publicMarkets.isLive?"pos":"warn"}>PUBLIC FEED {publicMarkets.connection}</Tag></div>
        </div>
        <div className="veto-glass-panel rounded-2xl p-5">
          <div className="flex items-center justify-between"><span className="veto-eyebrow">OBSERVATION STACK</span><Radar className="size-4 text-primary"/></div>
          <div className="mt-5 space-y-2">
            <Layer icon={Activity} title="Market state" text="Regime · volatility · liquidity" />
            <Layer icon={ShieldCheck} title="Venue integrity" text="Freshness · incidents · reliability" />
            <Layer icon={DatabaseZap} title="Evidence quality" text="Coverage · lineage · confidence" />
          </div>
        </div>
      </div>
    </section>
    {showSafetyDiagnostic && <DependencyStatusCallout reasonCode={safety.reasonCode} label="MARKET SAFETY" publicFeedLive={publicMarkets.isLive}/>} 
    <MarketStateStrip/>
    <section className="grid gap-4 xl:grid-cols-[1.18fr_.82fr]"><MarketStateHistoryPanel/><MarketSafetyPanel/></section>
    <VenueReliabilityMatrix/>
    <section className="grid gap-4 xl:grid-cols-[1.08fr_.92fr]"><VenueReliabilityHistory/><VenueHealthIncidents/></section>
    <LiveMarkets/>
  </div>;
}

function Layer({icon:Icon,title,text}:{icon:typeof Activity;title:string;text:string}){
  return <div className="veto-control-cell flex items-center gap-3 rounded-xl p-3"><span className="grid size-9 shrink-0 place-items-center rounded-lg border border-white/[.06] bg-black/20 text-primary"><Icon className="size-4"/></span><div><div className="text-xs font-semibold">{title}</div><div className="mt-0.5 text-[10px] text-muted-foreground">{text}</div></div></div>;
}