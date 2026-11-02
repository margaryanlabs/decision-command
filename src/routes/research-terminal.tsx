import {createFileRoute} from "@tanstack/react-router";
import {PublicNav} from "@/components/public/public-nav";
import {ResearchSectionNav} from "@/components/research/research-section-nav";
import {UnifiedResearchTerminal} from "@/components/research/unified-research-terminal";
import {UnifiedAssetScope} from "@/components/system/unified-asset-scope";
import {MarketSourceStatus} from "@/components/system/market-source-status";
import {TechnicalTerms} from "@/components/system/technical-terms";

import "@/components/shared/veto-unified-workspace-surfaces.css";

export const Route=createFileRoute("/research-terminal")({
  head:()=>({meta:[
    {title:"VETO Research Terminal — Unified Scientific Workstation | Margaryan Labs"},
    {name:"description",content:"Explore VETO's real scientific market evidence, fixed research hypotheses, server-registered future data, controlled experiments and source integrity from a single read-only command terminal."},
  ]}),
  component:ResearchTerminalPage,
});
function ResearchTerminalPage(){
  return <div className="veto-research-terminal min-h-screen min-w-0 bg-background text-foreground">
    <PublicNav/>
    <div className="veto-research-subnav-wrap mx-auto max-w-[1600px] min-w-0 px-3 min-[380px]:px-5 sm:px-8"><ResearchSectionNav/></div>
    <div className="mx-auto max-w-[1650px] px-3 min-[380px]:px-5 sm:px-8"><MarketSourceStatus compact/></div>
    <div className="mx-auto max-w-[1650px] px-3 min-[380px]:px-5 sm:px-8"><UnifiedAssetScope research compact/></div>
    <UnifiedResearchTerminal/>
    <div className="mx-auto max-w-[1650px] px-3 min-[380px]:px-5 sm:px-8"><TechnicalTerms/></div>
  </div>;
}
