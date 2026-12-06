import type {FinancialContextV1,ContextReceipt} from "./veto-financial-context";
import type {EyeImpactGraph} from "./eye-impact-graph";

/** Read-only point-in-time public world inventory. Reuses existing instrument
 * identities and EYE graph; does not discover events, infer causality, fetch
 * data, or authenticate a source. Only trusted server projections admitted.
 * Private portfolios, dialogue, watches and memory are intentionally excluded.
 */
type WorldInstrument={id:string;symbol:string;kind:string;currency:string|null;venue:string;state:"OBSERVED"|"STALE"|"UNAVAILABLE";observation:ContextReceipt|null};
type Publication={id:string;sourceId:string;url:string;sourceTimeMs:number;availableMs:number;timeBasis:"PUBLISHER_PUBLISHED"|"INDEX_FIRST_SEEN"};
type Mention={publicationId:string;instrumentId:string;relation:"LITERAL_SOURCE_MENTION";status:"SOURCE_TEXT";mapping:"UNIQUE_IN_PROVIDED_CONTEXTS"};
export type WorldModel={version:"financial-world-v1";cutoffMs:number;state:"READY"|"PARTIAL"|"UNAVAILABLE";
 instruments:WorldInstrument[];publications:Publication[];mentions:Mention[];
 rejectedContexts:number;rejectedPublications:number;ambiguousMentions:number;
 causalAttribution:false;authorizesTrade:false};
const stamp=(n:unknown):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=1e12&&n<=4102444800000;
const key=(s:unknown):s is string=>typeof s==="string"&&s.length>0&&s.length<=180&&!/[\u0000-\u001f\u007f]/.test(s);
const hash=(s:unknown):s is string=>typeof s==="string"&&/^[a-f0-9]{64}$/.test(s);
const kinds=["equity","depositary_receipt","etf","exchange_traded_product","fx_pair","cash_index","spot_reference","commodity_reference","crypto_spot"];
function canonicalUrl(raw:unknown):string|null{
 if(typeof raw!=="string"||raw.length>2000)return null;
 try{const u=new URL(raw);if(u.protocol!=="https:"||u.username||u.password)return null;u.hash="";return u.href;}catch{return null;}
}
function project(c:FinancialContextV1,cutoff:number):WorldInstrument|null{
 const i=c?.instrument;
 if(c?.version!=="financial-context-v1"||c.cutoffMs!==cutoff||c.authorizesTrade!==false||!i||
  !key(i.id)||!key(i.symbol)||!kinds.includes(i.kind)||typeof i.venue!=="string"||
  (i.currency!==null&&!key(i.currency))||!["OBSERVED","STALE","UNAVAILABLE"].includes(c.dataState))return null;
 const o=c.observation;
 if(c.dataState==="UNAVAILABLE"&&o!==null)return null;
 if(c.dataState!=="UNAVAILABLE"&&(!o||o.instrumentId!==i.id||!hash(o.evidenceId)||!key(o.source)||
  !stamp(o.observedMs)||!stamp(o.availableMs)||o.observedMs>o.availableMs||o.availableMs>cutoff||
  !["CLOSED_BAR","REFERENCE","FILING","OFFICIAL_RELEASE"].includes(o.observationKind)||
  (o.interval!==null&&!["1h","4h","1day"].includes(o.interval))||
  (o.observationKind==="CLOSED_BAR"&&o.interval===null)))return null;
 return {id:i.id,symbol:i.symbol,kind:i.kind,currency:i.currency,venue:i.venue,state:c.dataState,
  observation:o?{instrumentId:o.instrumentId,source:o.source,evidenceId:o.evidenceId,observedMs:o.observedMs,availableMs:o.availableMs,interval:o.interval,observationKind:o.observationKind}:null};
}

export function buildFinancialWorld(cutoffMs:number,contexts:readonly FinancialContextV1[],eye:EyeImpactGraph|null):WorldModel{
 if(!stamp(cutoffMs)||!Array.isArray(contexts)||contexts.length>256)throw Error("INVALID_WORLD_SCOPE");
 const model:WorldModel={version:"financial-world-v1",cutoffMs,state:"UNAVAILABLE",instruments:[],publications:[],mentions:[],
  rejectedContexts:0,rejectedPublications:0,ambiguousMentions:0,causalAttribution:false,authorizesTrade:false};
 const groups=new Map<string,WorldInstrument[]>(),seenReceipts=new Map<string,Set<string>>();
 // Track valid projected identities before conflict rejection. Rejecting one
 // listing must not manufacture a unique ticker match for another listing.
 const symbolIdentities=new Map<string,Set<string>>();
 for(const c of contexts){
  const p=project(c,cutoffMs);
  if(!p){model.rejectedContexts++;continue;}
  const rows=groups.get(p.id)??[];rows.push(p);groups.set(p.id,rows);
  const identities=symbolIdentities.get(p.symbol)??new Set<string>();identities.add(p.id);symbolIdentities.set(p.symbol,identities);
  if(p.observation){const ids=seenReceipts.get(p.observation.evidenceId)??new Set<string>();ids.add(p.id);seenReceipts.set(p.observation.evidenceId,ids);}
 }
 for(const rows of groups.values()){
  const first=rows[0]!;
  if(rows.some(p=>JSON.stringify(p)!==JSON.stringify(first))||
   (first.observation&&(seenReceipts.get(first.observation.evidenceId)?.size??0)>1)){
   model.rejectedContexts+=rows.length;continue;
  }
  model.instruments.push(first);
 }
 model.instruments.sort((a,b)=>a.id.localeCompare(b.id));
 // EYE remains the source graph. Import only source publications and literal
 // mentions, not speculative paths or correlation edges lacking canonical IDs.
 if(eye&&stamp(eye.newsAsOf)&&eye.newsAsOf<=cutoffMs&&Array.isArray(eye.nodes)&&eye.nodes.length<=256&&Array.isArray(eye.edges)&&eye.edges.length<=512){
  const nodes=new Map<string,typeof eye.nodes[number]>(),duplicate=new Set<string>();
  for(const n of eye.nodes){if(!n||typeof n.id!=="string")continue;if(nodes.has(n.id))duplicate.add(n.id);else nodes.set(n.id,n);}
  const publicationUrls=new Map<string,string>();
  for(const n of nodes.values()){
   if(n.kind!=="EVENT")continue;
   const url=canonicalUrl(n.sourceUrl);
   if(duplicate.has(n.id)||!url||n.id!=="event:"+url||!key(n.sourceId)||!key(n.sourceAdapterId)||
    !stamp(n.sourceAt)||!stamp(n.ingestedAt)||n.sourceAt>n.ingestedAt||n.ingestedAt>eye.newsAsOf||
    (n.sourceTimeBasis!=="PUBLISHER_PUBLISHED"&&n.sourceTimeBasis!=="INDEX_FIRST_SEEN")){
    model.rejectedPublications++;continue;
   }
   publicationUrls.set(n.id,url);
   model.publications.push({id:n.id,sourceId:n.sourceId,url,sourceTimeMs:n.sourceAt,availableMs:n.ingestedAt,timeBasis:n.sourceTimeBasis});
  }
  // Index only admitted, deduplicated instruments. Multiple matches stay
  // ambiguous; never pick a venue merely to save a scan.
  const bySymbol=new Map<string,{instrument:WorldInstrument;count:number}>();
  for(const instrument of model.instruments){
   const match=bySymbol.get(instrument.symbol);
   if(match)match.count++;else bySymbol.set(instrument.symbol,{instrument,count:1});
  }
  const seen=new Set<string>();
  for(const edge of eye.edges){
   if(!edge||edge.kind!=="LITERAL_SOURCE_MENTION"||edge.status!=="SOURCE_TEXT"||!publicationUrls.has(edge.from))continue;
   const event=nodes.get(edge.from),target=nodes.get(edge.to);
   if(!event||!target||target.kind!=="ASSET"||duplicate.has(edge.to)||edge.to!=="asset:"+target.label||
    edge.evidenceId!==event.sourceId||canonicalUrl(edge.sourceUrl)!==publicationUrls.get(edge.from))continue;
   const match=bySymbol.get(target.label);
   if(!match||match.count!==1||symbolIdentities.get(target.label)?.size!==1){model.ambiguousMentions++;continue;}
   const instrument=match.instrument,pair=JSON.stringify([edge.from,instrument.id]);
   if(seen.has(pair))continue;
   seen.add(pair);model.mentions.push({publicationId:edge.from,instrumentId:instrument.id,relation:"LITERAL_SOURCE_MENTION",status:"SOURCE_TEXT",mapping:"UNIQUE_IN_PROVIDED_CONTEXTS"});
  }
 }else if(eye!==null){model.rejectedPublications++;}
 model.publications.sort((a,b)=>a.id.localeCompare(b.id));model.mentions.sort((a,b)=>a.publicationId.localeCompare(b.publicationId)||a.instrumentId.localeCompare(b.instrumentId));
 const observed=model.instruments.filter(i=>i.state==="OBSERVED").length;
 model.state=observed===0&&model.publications.length===0?"UNAVAILABLE":
  observed===model.instruments.length&&observed>0&&!model.rejectedContexts&&!model.rejectedPublications&&!model.ambiguousMentions?"READY":"PARTIAL";
 return model;
}
