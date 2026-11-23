import {createFileRoute} from "@tanstack/react-router";
import {VetoEyeLitePage} from "@/components/charts/veto-eye-lite";
import {SynapsePanel,synapseContext,synapseUiEnabled} from "@/components/ai/veto-synapse";
import {useI18n} from "@/lib/i18n";

export const Route = createFileRoute("/veto-ai")({
  // Operator Synapse remains behind its feature flag. The public route only
  // exposes source-backed read-only VETO AI world intelligence, not operator tools.
  validateSearch:search=>({
    symbol:search["symbol"]==="ETHUSDT"?"ETH":undefined,
    interval:search["interval"]==="15m"||search["interval"]==="1h"?search["interval"]:undefined,
    mode:search["mode"]==="paper"||search["mode"]==="live"?search["mode"]:undefined,
  } as const),
  head:()=>({meta:synapseUiEnabled
    ?[{title:"VETO AI · Research Workspace"},{name:"robots",content:"noindex, nofollow"}]
    :[{title:"VETO AI — Global Intelligence & Multi-Asset Research | VETO"},
      {name:"description",content:"VETO AI brings together global evidence, macroeconomic releases, market research and transparent decisions across asset classes."}]}),
  component:VetoAiRoute,
});

function VetoAiRoute() {
  // Keep the previously feature-gated internal research workspace intact.
  // Public VETO AI is a read-only, source-evidence surface until the
  // governed multi-agent orchestrator is independently accepted.
  return synapseUiEnabled?<ResearchWorkspace/>:<VetoEyeLitePage/>;
}

function ResearchWorkspace() {
  const {locale}=useI18n();
  const {symbol,interval,mode}=Route.useSearch();
  return <main className="synapse-workspace">
    <h1>VETO AI · Research Workspace</h1>
    <SynapsePanel context={synapseContext(locale==="ru",symbol,interval,mode)} workspace/>
  </main>;
}
