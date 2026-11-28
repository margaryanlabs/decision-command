import {createFileRoute,notFound} from "@tanstack/react-router";
import {SynapsePanel,synapseContext,synapseUiEnabled} from "@/components/ai/veto-synapse";
import {useI18n} from "@/lib/i18n";
import {useState} from "react";
import {pilotSymbol} from "@/domain/veto-ai-workspace";

export const Route = createFileRoute("/veto-ai")({
  beforeLoad:() => { if (!synapseUiEnabled) throw notFound(); },
  validateSearch:search=>({
    // Normalization must be idempotent: TanStack can validate already-normalized search.
    symbol:search["symbol"]==="SOLUSDT"||search["symbol"]==="SOL"?"SOL":search["symbol"]==="ETHUSDT"||search["symbol"]==="ETH"?"ETH":undefined,
    interval:search["interval"]==="15m"||search["interval"]==="1h"?search["interval"]:undefined,
    mode:search["mode"]==="paper"||search["mode"]==="live"?search["mode"]:undefined,
  } as const),
  head:()=>({meta:[{title:"VETO AI · Research Workspace"},{name:"robots",content:"noindex, nofollow"}]}),
  component:ResearchWorkspace,
});

function ResearchWorkspace() {
  const {locale}=useI18n();
  const {symbol,interval,mode}=Route.useSearch();
  const ru=locale==="ru";
  const [theme,setTheme]=useState<"dark"|"light">("dark");
  return <main className="synapse-workspace synapse-ai-workspace" data-ai-theme={theme} lang={ru?"ru":"en"}>
    <header className="synapse-ai-header">
      <div><p className="synapse-ai-kicker">VETO INTELLIGENCE</p><h1>VETO AI</h1>
        <p>{ru?"Финансовый интеллект · исследовательский доступ":"Financial intelligence · research access"}</p></div>
      <button type="button" className="synapse-ai-theme" aria-pressed={theme==="light"} onClick={()=>setTheme(v=>v==="dark"?"light":"dark")}>
        {theme==="dark"?(ru?"Светлая тема":"Light theme"):(ru?"Тёмная тема":"Dark theme")}
      </button>
    </header>
    <SynapsePanel context={synapseContext(ru,symbol==="SOL"?"BTC":symbol,interval,mode)} pilotAsset={pilotSymbol(symbol)} workspace/>
  </main>;
}
