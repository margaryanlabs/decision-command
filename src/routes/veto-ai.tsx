import {createFileRoute,Link,notFound} from "@tanstack/react-router";
import {SynapsePanel,synapseContext,synapseUiEnabled} from "@/components/ai/veto-synapse";
import {useI18n} from "@/lib/i18n";
import {chartsProductSite} from "@/lib/veto-charts-public-seo";

export const Route = createFileRoute("/veto-ai")({
  beforeLoad:() => { if (!chartsProductSite && !synapseUiEnabled) throw notFound(); },
  validateSearch:search=>({
    symbol:search["symbol"]==="ETHUSDT"||search["symbol"]==="ETH"?"ETH":undefined,
    interval:search["interval"]==="15m"||search["interval"]==="1h"?search["interval"]:undefined,
    mode:search["mode"]==="paper"||search["mode"]==="live"?search["mode"]:undefined,
  } as const),
  head:()=>({meta:[{title:"VETO AI · Research Workspace"},{name:"robots",content:"noindex, nofollow"}]}),
  component:ResearchWorkspace,
});

function ResearchWorkspace() {
  const {locale}=useI18n();
  const ru=locale==="ru";
  const {symbol,interval,mode}=Route.useSearch();
  return <main className="synapse-workspace vi-workspace">
    <h1>VETO AI</h1>
    {synapseUiEnabled ? <SynapsePanel context={synapseContext(ru,symbol,interval,mode)} workspace/> :
      <section aria-labelledby="veto-ai-research-heading">
        <h2 id="veto-ai-research-heading">{ru ? "Исследования рынка" : "Market research"}</h2>
        <p>{ru
          ? "Чат Synapse и Исследовательский совет доступны в закрытом контуре. Открытые исследования и первоисточники доступны в VETO Eye и VETO Invest."
          : "Synapse chat and the Research Council are available through restricted access. Open research and primary sources are available in VETO Eye and VETO Invest."}</p>
        <div className="vi-actions">
          <Link to="/eye-lite" className="vi-action">VETO Eye</Link>
          <Link to="/invest" search={{symbol:"AAPL"}} className="vi-action">VETO Invest</Link>
        </div>
      </section>}
  </main>;
}
