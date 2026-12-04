import { createFileRoute } from "@tanstack/react-router";
import { PublicNav } from "@/components/public/public-nav";
import { VetoIntelligenceWire } from "@/components/public/veto-intelligence-wire";
import { VetoChiefIntelligence } from "@/components/public/veto-chief-intelligence";
import { MarketSourceStatus } from "@/components/system/market-source-status";

export const Route = createFileRoute("/intelligence-wire")({
  head: () => ({ meta: [
    { title: "VETO Intelligence Wire — Evidence & Research Updates" },
    { name: "description", content: "Source-backed VETO platform updates, research evidence and explicit data-health limitations. No fabricated market signals." },
  ] }),
  component: IntelligenceWire,
});

function IntelligenceWire() {
  return <div className="min-h-screen bg-[#050608] text-white">
    <PublicNav />
    <main className="mx-auto max-w-[1580px] px-4 pb-20 pt-5 sm:px-8">
      <MarketSourceStatus compact />
      <VetoChiefIntelligence />
      <VetoIntelligenceWire />
    </main>
  </div>;
}
