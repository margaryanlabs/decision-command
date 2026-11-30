import type {EyeGlobalDesk,EyeGlobalLensId,EyeResearchEvidence} from "./eye-global-research";

/** Read-only, machine-readable evidence ledger for an on-screen research lens.
 * No private identifiers, account data, inferred asset quotes or fake LLM runs.
 */
export type EyeEvidencePassport={
  schema:"veto-eye/evidence-passport/v1";
  product:"VETO EYE";
  lens:EyeGlobalLensId;
  capturedAt:number;
  contextObservedAt:number|null;
  contextFresh:boolean;
  classification:"HEURISTIC_TOPIC_ROUTING_NOT_FACT_CHECKED";
  quote:{
    venue:"Hyperliquid";kind:"PERPETUAL";symbol:string;observedAt:number
  }|null;
  quoteStatus:"OBSERVED_PERPETUALS"|"NOT_CONNECTED";
  headlineStatus:"CURRENT"|"STALE"|"NO_VERIFIED_SOURCE";
  totalLinkedHeadlines:number;
  /** Each original URL and its timestamp interpretation. No paraphrased claims. */
  publicSources:Array<Pick<EyeResearchEvidence,
    "id"|"title"|"url"|"source"|"observedAt"|"clock"|"topic"|"matchBasis"|"sourceAdapterId"|"ingestedAt">>;
  workflow:Array<{id:string;state:string;description:string}>;
  constraints:readonly [
    "LINKED_HEADLINE_NOT_INDEPENDENT_FACT_CHECK",
    "NO_CAUSAL_ATTRIBUTION",
    "NO_UNLICENSED_CROSS_ASSET_QUOTE",
    "NOT_AN_AUTONOMOUS_AGENT_RUN",
    "NOT_AN_ORDER_OR_TRADE_SIGNAL"
  ];
};
const CONSTRAINTS=Object.freeze([
  "LINKED_HEADLINE_NOT_INDEPENDENT_FACT_CHECK",
  "NO_CAUSAL_ATTRIBUTION",
  "NO_UNLICENSED_CROSS_ASSET_QUOTE",
  "NOT_AN_AUTONOMOUS_AGENT_RUN",
  "NOT_AN_ORDER_OR_TRADE_SIGNAL"
] as const);
export function buildEyeEvidencePassport(
  desk:EyeGlobalDesk,lensId:EyeGlobalLensId
):EyeEvidencePassport|null{
  const lens=desk.lanes.find(item=>item.id===lensId);
  if(!lens||!Number.isSafeInteger(desk.asOf)||desk.asOf<=0)return null;
  const quote=lens.quoteState==="OBSERVED_PERPETUALS"&&
    lens.id==="DIGITAL_ASSETS"&&
    typeof lens.quoteSymbol==="string"&&lens.quoteSymbol.length>0&&
    typeof lens.observedQuoteAt==="number"&&
    Number.isSafeInteger(lens.observedQuoteAt)&&lens.observedQuoteAt>0
    ?{venue:"Hyperliquid" as const,kind:"PERPETUAL" as const,
      symbol:lens.quoteSymbol,observedAt:lens.observedQuoteAt}:null;
  const publicSources=lens.publishedEvidence.map(item=>({
    id:item.id,title:item.title,source:item.source,url:item.url,
    observedAt:item.observedAt,clock:item.clock,topic:item.topic,
    matchBasis:item.matchBasis,
    ...(item.sourceAdapterId!==undefined?{sourceAdapterId:item.sourceAdapterId}:{}),
    ...(item.ingestedAt!==undefined?{ingestedAt:item.ingestedAt}:{})
  }));
  return {
    schema:"veto-eye/evidence-passport/v1",product:"VETO EYE",
    lens:lens.id,capturedAt:desk.asOf,
    contextObservedAt:desk.sourceObservedAt,
    contextFresh:desk.sourceIsFresh,
    classification:"HEURISTIC_TOPIC_ROUTING_NOT_FACT_CHECKED",
    quote,quoteStatus:quote?"OBSERVED_PERPETUALS":"NOT_CONNECTED",
    headlineStatus:lens.evidenceState,
    totalLinkedHeadlines:lens.evidenceCount,
    publicSources,
    workflow:lens.steps.map(step=>({
      id:step.id,state:step.state,description:step.detailEn
    })),
    constraints:CONSTRAINTS
  };
}
export function formatEyeEvidencePassport(passport:EyeEvidencePassport):string{
  return JSON.stringify(passport,null,2);
}
