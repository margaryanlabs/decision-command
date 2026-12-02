import {readEyeSourceReceipts,type EyeLiveContext} from "./eye-lite-context.ts";
import {buildEyeMarketPulse} from "./eye-market-pulse.ts";
import {buildEyeImpactGraph} from "./eye-impact-graph.ts";
import {buildFinancialWorld} from "./veto-financial-world.ts";
import {pilotCryptoInstrument} from "./veto-crypto-research.ts";
import {projectFinancialContext} from "./veto-financial-context.ts";
import type {EyeMarketReport} from "./eye-lite-market";

/** Operator-only metadata projection. The caller must enforce explicit rights
 * approval and authentication before fetching. Reuses the actual EYE collection
 * ledger; no publisher text, social data, model calls or market-price inference.
 */
import {OFFICIAL_EYE_SOURCES} from "./veto-ai-v3-data-rights.ts";
const emptyMarket:EyeMarketReport={source:"Hyperliquid",observedAt:0,status:"UNAVAILABLE",markets:[],
 disclosure:"mark/24h prevDayPx and 24h realized volatility from closed 1h candles; not predictive"};
export function projectEyeWorld(symbol:unknown,context:EyeLiveContext|null,cutoffMs:number){
 const instrument=pilotCryptoInstrument(symbol);
 if(!instrument)throw Error("INVALID_EYE_SCOPE");
 const scope=projectFinancialContext(instrument,cutoffMs,null,null);
 const world=(graph:Parameters<typeof buildFinancialWorld>[2])=>buildFinancialWorld(cutoffMs,[scope],graph);
 const base={version:"eye-world-context-v1" as const,scope:"OFFICIAL_PUBLICATION_METADATA_ONLY" as const,
  marketState:"NOT_REQUESTED" as const,causalAttribution:false as const,authorizesTrade:false as const};
 if(!context||!Number.isSafeInteger(context.asOf)||context.asOf>cutoffMs||cutoffMs-context.asOf>15*60000||
  context.sources.news!=="READY"||!Array.isArray(context.news)||context.news.length>100)
  return {...base,state:"UNAVAILABLE" as const,world:world(null)};
 const receipts=readEyeSourceReceipts(context.sourceReceipts,context.asOf).filter(r=>OFFICIAL_EYE_SOURCES.some(id=>id===r.id));
 const news=context.news.filter(n=>n&&n.timestampBasis==="PUBLISHER_PUBLISHED"&&
  receipts.some(r=>r.status==="READY"&&r.id===n.sourceAdapterId&&r.checkedAt===n.ingestedAt)&&
  Number.isSafeInteger(n.publishedAt)&&n.ingestedAt!==undefined&&n.publishedAt<=n.ingestedAt);
 const scoped:EyeLiveContext={asOf:context.asOf,sourceReceipts:receipts,news,social:[],sentiment:null,
  sources:{news:news.length?"READY":"EMPTY",social:"UNAVAILABLE",sentiment:"UNAVAILABLE",x:"NOT_CONNECTED"}};
 if(!news.length)return {...base,state:"UNAVAILABLE" as const,world:world(null)};
 const pulse=buildEyeMarketPulse(emptyMarket,"error",scoped,"ready",instrument.symbol,cutoffMs);
 const graph=buildEyeImpactGraph(pulse,[instrument.symbol],[],[],cutoffMs,scoped.news);
 const projected=world(graph);
 return {...base,state:projected.publications.length?"SOURCE_BACKED" as const:"UNAVAILABLE" as const,world:projected};
}
