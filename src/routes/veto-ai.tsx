import {createFileRoute,notFound} from "@tanstack/react-router";
import {SynapsePanel,synapseContext,synapseUiEnabled} from "@/components/ai/veto-synapse";
import {useI18n} from "@/lib/i18n";

export const Route = createFileRoute("/veto-ai")({
  beforeLoad:() => { if (!synapseUiEnabled) throw notFound(); },
  validateSearch:search=>({
    // Normalization must be idempotent: TanStack can validate already-normalized search.
    symbol:search["symbol"]==="ETHUSDT"||search["symbol"]==="ETH"?"ETH":undefined,
    interval:search["interval"]==="15m"||search["interval"]==="1h"?search["interval"]:undefined,
    mode:search["mode"]==="paper"||search["mode"]==="live"?search["mode"]:undefined,
  } as const),
  head:()=>({meta:[{title:"VETO AI · Research Workspace"},{name:"robots",content:"noindex, nofollow"}]}),
  component:ResearchWorkspace,
});

function ResearchWorkspace() {
  const {locale}=useI18n();
  const {symbol,interval,mode}=Route.useSearch();
  return <main className="synapse-workspace">
    <h1>VETO AI · Research Workspace</h1>
    <SynapsePanel context={synapseContext(locale==="ru",symbol,interval,mode)} workspace/>
  </main>;
}
