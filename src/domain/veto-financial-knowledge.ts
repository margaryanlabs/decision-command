import {verifyFinancialClaim,type NumericClaim} from "./veto-claim-verification.ts";
import type {FinancialContextV1} from "./veto-financial-context";
import type {CryptoResearch} from "./veto-crypto-research";
import type {EquityResearch} from "./veto-equity-research";

/** Public, versioned, point-in-time knowledge snapshot, not a new database.
 * Reuse Claim Verification for all numerical admission. Requests select facts,
 * never supply their values. Context and evidence originate on the trusted
 * server. Persist only via the existing immutable object store after replay
 * verification; no private data, source acquisition or causal assertions.
 */
type Selector=Pick<NumericClaim,"instrumentId"|"metric"|"unit"|"period">;
type Input={selector:Selector;context:FinancialContextV1;evidence:{crypto?:CryptoResearch|null;equity?:EquityResearch|null}};
type Fact={key:string;revisionKey:string;instrumentId:string;metric:NumericClaim["metric"];unit:NumericClaim["unit"];period:NumericClaim["period"];
 value:number;receiptId:string;source:string;observedMs:number;availableMs:number};
type Entry={key:string;state:"OBSERVED"|"MULTIPLE_REVISIONS"|"CONFLICT";versions:Fact[];selectedRevisionKey:string|null};
export type KnowledgeSnapshot={version:"financial-knowledge-v1";cutoffMs:number;state:"READY"|"PARTIAL"|"UNAVAILABLE";
 entries:Entry[];rejected:number;conflicts:number;multipleRevisions:number;authorizesTrade:false};
const stamp=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=1e12&&v<=4102444800000;
const keyText=(v:unknown):v is string=>typeof v==="string"&&v.length>0&&v.length<=180&&!/[\u0000-\u001f\u007f]/.test(v);
function periodProjection(p:NumericClaim["period"]):NumericClaim["period"]{
 return p.kind==="CLOSED_BAR"?{kind:p.kind,endMs:p.endMs,hours:p.hours}:
  {kind:p.kind,frequency:p.frequency,start:p.start,end:p.end,accession:p.accession};
}
function factKey(s:Selector):string{
 const p=s.period;
 return JSON.stringify([s.instrumentId,s.metric,s.unit,p.kind,...(p.kind==="CLOSED_BAR"?[p.endMs,p.hours]:[p.frequency,p.start,p.end])]);
}
export function buildFinancialKnowledge(cutoffMs:number,inputs:readonly Input[]):KnowledgeSnapshot{
 if(!stamp(cutoffMs)||!Array.isArray(inputs)||inputs.length>1024)throw Error("INVALID_KNOWLEDGE_SCOPE");
 const result:KnowledgeSnapshot={version:"financial-knowledge-v1",cutoffMs,state:"UNAVAILABLE",entries:[],rejected:0,conflicts:0,multipleRevisions:0,authorizesTrade:false};
 const groups=new Map<string,Fact[]>();
 for(const input of inputs){
  if(!input||!input.selector||!keyText(input.selector.instrumentId)||!input.selector.period||input.context?.cutoffMs!==cutoffMs){
   result.rejected++;continue;
  }
  const s=input.selector;
  // A constant comparison only retrieves the verifier's evidence-bound actual.
  // The verdict itself is intentionally ignored; no caller claim is stored.
  const v=verifyFinancialClaim({...s,cutoffMs,operator:"EQ",value:0},input.context,input.evidence);
  const o=input.context.observation;
  if(v.status==="UNVERIFIABLE"||v.observedValue===null||!Number.isFinite(v.observedValue)||!v.receiptId||!o||!keyText(o.source)){
   result.rejected++;continue;
  }
  const period=periodProjection(s.period),key=factKey(s);
  const revisionKey=JSON.stringify([key,period.kind==="FILING"?period.accession:null,v.receiptId]);
  const fact:Fact={key,revisionKey,instrumentId:s.instrumentId,metric:s.metric,unit:s.unit,period,value:v.observedValue,
   receiptId:v.receiptId,source:o.source,observedMs:o.observedMs,availableMs:o.availableMs};
  const list=groups.get(key)??[];list.push(fact);groups.set(key,list);
 }
 for(const [key,rows] of groups){
  const byRevision=new Map<string,Fact[]>();
  for(const fact of rows){const list=byRevision.get(fact.revisionKey)??[];list.push(fact);byRevision.set(fact.revisionKey,list);}
  const versions:Fact[]=[];let conflict=false;
  for(const list of byRevision.values()){
   const first=list[0]!;
   if(list.some(f=>JSON.stringify(f)!==JSON.stringify(first))){conflict=true;continue;}
   versions.push(first);
  }
  versions.sort((a,b)=>a.availableMs-b.availableMs||a.revisionKey.localeCompare(b.revisionKey));
  // Different source receipts may carry the same fact or an amendment. Never
  // choose a winner for a fiscal period simply because it was captured later.
  const state=conflict?"CONFLICT":versions.length>1?"MULTIPLE_REVISIONS":"OBSERVED";
  if(conflict)result.conflicts++;
  else if(state==="MULTIPLE_REVISIONS")result.multipleRevisions++;
  result.entries.push({key,state,versions,selectedRevisionKey:state==="OBSERVED"?versions[0]?.revisionKey??null:null});
 }
 result.entries.sort((a,b)=>a.key.localeCompare(b.key));
 const usable=result.entries.some(e=>e.selectedRevisionKey!==null);
 result.state=!result.entries.length?"UNAVAILABLE":usable&&!result.rejected&&!result.conflicts&&!result.multipleRevisions?"READY":"PARTIAL";
 return result;
}
