import {chartsProductSite} from "@/lib/veto-charts-public-seo";
import {createFileRoute,notFound} from "@tanstack/react-router";
import {SynapsePanel,synapseContext,synapseUiEnabled} from "@/components/ai/veto-synapse";
import {VetoAiDialogue,UnsupportedPilotHandoff} from "@/components/ai/veto-ai-dialogue";
import {useI18n} from "@/lib/i18n";
import {pilotSymbol,pilotHandoff} from "@/domain/veto-ai-workspace";
export const Route=createFileRoute("/veto-ai")({
 beforeLoad:()=>{if(!chartsProductSite&&!synapseUiEnabled)throw notFound();},
 validateSearch:search=>({
 symbol:pilotHandoff(search["symbol"]),
 interval:search["interval"]==="15m"||search["interval"]==="1h"||search["interval"]==="4h"?search["interval"]:undefined,
 mode:search["mode"]==="paper"||search["mode"]==="live"?search["mode"]:undefined,
 } as const),
 head:()=>({meta:[{title:"VETO AI · Financial Intelligence"},{name:"description",content:"VETO AI connects market observations, hypothesis challenges and financial memory in a protected financial research dialogue. Closed research pilot."},{name:"robots",content:"noindex, nofollow"}]}),
 component:Workspace
});
function Workspace(){
 const {locale}=useI18n(),ru=locale==="ru";
 const {symbol,interval,mode}=Route.useSearch();
 if(symbol==="unsupported")return <UnsupportedPilotHandoff ru={ru}/>;
 const asset=pilotSymbol(symbol);
 return <VetoAiDialogue assetLink={symbol!==undefined} key={asset} ru={ru} initialAsset={asset} restrictedWorkspace={synapseUiEnabled?(currentAsset)=><SynapsePanel key={currentAsset+":"+interval+":"+mode} context={synapseContext(ru,currentAsset==="ETHUSDT"?"ETH":"BTC",interval,mode)} pilotAsset={currentAsset} workspace/>:undefined}/>;
}
