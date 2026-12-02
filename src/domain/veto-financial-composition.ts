import type {buildFinancialAnswer} from "./veto-financial-answer";
import type {projectReceivedCryptoResearch} from "./veto-crypto-research";
type Answer=NonNullable<ReturnType<typeof buildFinancialAnswer>>;
type Crypto=NonNullable<ReturnType<typeof projectReceivedCryptoResearch>>;
type Scope={task:string;symbol:string|null;instrumentId:string|null};
type Fact={metric:string;value:number;unit:string;window:string};
type Section=Scope&{evidence:{receiptId:string;source:unknown;captureMs:number;period:Record<string,string>;basis:string;archiveState:string;verification:string;sourceUrl:string|null};facts:Fact[];missing:string[]};
type Input={scope:Scope;answer:Answer|null}|{scope:Scope;crypto:Crypto|null};
const stamp=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=1e12&&v<=4102444800000;
const hash=(v:unknown):v is string=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const same=(a:Scope,b:Scope)=>a.task===b.task&&a.symbol===b.symbol&&a.instrumentId===b.instrumentId;
const key=(s:Scope)=>JSON.stringify([s.task,s.symbol,s.instrumentId]);
const ages:Record<string,number>={COMPANY_FUNDAMENTALS:3600000,EARNINGS:3600000,COMMODITY_RESEARCH:900000,FX_RESEARCH:10800000,TREASURY_CURVE:5400000};
function cryptoSection(scope:Scope,c:Crypto|null,now:number):Section|null{
 if(!c||c.version!=="received-crypto-research-v1"||c.authorizesTrade!==false||c.sourceVerification!=="SERVER_REPORTED"||scope.task!=="CRYPTO_RESEARCH"||!["BTCUSDT","ETHUSDT","SOLUSDT"].includes(scope.symbol??"")||scope.instrumentId!=="spot:binance_us:"+scope.symbol)return null;
 const x=c.context,r=c.research,o=x.observation,s=r.snapshot,i=x.instrument;
 if(x.version!=="financial-context-v1"||x.authorizesTrade!==false||x.dataState!=="OBSERVED"||i.id!==scope.instrumentId||i.symbol+"USDT"!==scope.symbol||i.kind!=="crypto_spot"||i.venue!=="Binance.US Spot"||i.currency!=="USDT"||!o||o.instrumentId!==i.id||o.source!=="binance_us_spot_klines"||o.interval!=="1h"||o.observationKind!=="CLOSED_BAR"||!hash(o.evidenceId)||!stamp(o.observedMs)||o.observedMs%3600000!==0||!stamp(o.availableMs)||!stamp(x.cutoffMs)||!stamp(c.receivedMs)||!(o.observedMs<=o.availableMs&&o.availableMs<=x.cutoffMs&&x.cutoffMs<=c.receivedMs&&c.receivedMs<=now)||now-o.observedMs>=7200000||now-c.receivedMs>120000)return null;
 if(r.version!=="crypto-research-v1"||r.state!=="OBSERVED"||r.authorizesTrade!==false||r.decision!=="WAIT"||r.instrumentId!==i.id||r.receiptId!==o.evidenceId||r.cutoffMs!==x.cutoffMs||!s||s.observedMs!==o.observedMs||![s.close,s.return1h,s.return24h].every(Number.isFinite)||s.close<=0||s.return1h<=-100||s.return24h<=-100)return null;
 return {...scope,evidence:{receiptId:o.evidenceId,source:o.source,captureMs:o.availableMs,period:{kind:"CLOSED_BAR",endMs:String(o.observedMs)},basis:"BINANCE_US_SPOT_CLOSED_BAR",archiveState:"NOT_ASSERTED",verification:"SERVER_REPORTED",sourceUrl:null},facts:[{metric:"CLOSE",value:s.close,unit:"USDT",window:"1H"},{metric:"RETURN",value:s.return1h,unit:"PERCENT",window:"1H"},{metric:"RETURN",value:s.return24h,unit:"PERCENT",window:"24H"}],missing:["EXECUTION_COSTS","CALIBRATED_PROBABILITY","VALIDATED_EDGE"]};
}
// Internal composition only: inputs are trusted adapter outputs, never request JSON.
export function composeFinancialResearch(inputs:readonly Input[],now:number){
 if(!stamp(now)||!Array.isArray(inputs)||inputs.length<1||inputs.length>4||new Set(inputs.map(x=>key(x.scope))).size!==inputs.length)return null;
 const sections:Section[]=[],unavailable:Scope[]=[];
 const typedInputs:readonly Input[]=inputs;
 for(const x of typedInputs){
  let section:Section|null=null;
  if("crypto" in x)section=cryptoSection(x.scope,x.crypto,now);
  else{
   const a=x.answer,e=a?.evidence,max=ages[x.scope.task];
   if(a&&e&&typeof max==="number"&&same(a,x.scope)&&a.version==="financial-answer-v1"&&a.state==="DESCRIPTIVE_ONLY"&&a.authorizesTrade===false&&a.causalAttribution===false&&a.forecast===null&&stamp(a.cutoffMs)&&stamp(e.captureMs)&&e.captureMs<=a.cutoffMs&&a.cutoffMs<=now&&now-e.captureMs<=max&&hash(e.receiptId)&&e.verification==="SERVER_ADAPTER_REPORTED"&&e.archiveState==="NOT_PERSISTED"&&a.facts.length>0&&a.facts.every(f=>Number.isFinite(f.value)))section={...x.scope,evidence:e,facts:a.facts,missing:a.missing};
  }
  if(section)sections.push(section);else unavailable.push(x.scope);
 }
 // One capture can legitimately support annual and quarterly statements of the
 // same issuer. A receipt reused across source/instrument/capture is conflicting.
 const conflicts=new Set<string>();
 for(const a of sections)for(const b of sections)if(a.evidence.receiptId===b.evidence.receiptId&&(a.instrumentId!==b.instrumentId||a.evidence.source!==b.evidence.source||a.evidence.captureMs!==b.evidence.captureMs))conflicts.add(a.evidence.receiptId);
 const admitted=sections.filter(s=>!conflicts.has(s.evidence.receiptId));
 for(const s of sections)if(conflicts.has(s.evidence.receiptId))unavailable.push({task:s.task,symbol:s.symbol,instrumentId:s.instrumentId});
 return {version:"financial-composition-v1",cutoffMs:now,state:!admitted.length?"UNAVAILABLE":unavailable.length?"PARTIAL":"DESCRIPTIVE_ONLY",sections:admitted,unavailable,conflictingReceipts:[...conflicts],synchronized:false,causalAttribution:false,forecast:null,authorizesTrade:false};
}
