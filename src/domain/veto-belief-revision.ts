import {compareKnowledgeMemory} from "./veto-knowledge-memory.ts";
import {compareClaimValue,type NumericClaim} from "./veto-claim-verification.ts";

/** Reassess a fixed numeric proposition about a logical observation/fiscal
 * period, not about the text of a specific filing or a future price.
 * Archives must be hash-verified and replay-verified by the trusted server.
 * A changed verdict is sample-relative, never authority to select a revision.
 */
type Archive=Parameters<typeof compareKnowledgeMemory>[0];
type Proposition=Pick<NumericClaim,"instrumentId"|"metric"|"unit"|"operator"|"value">&{
 period:{kind:"CLOSED_BAR";endMs:number;hours:1|24}|{kind:"FILING";frequency:"ANNUAL"|"QUARTER";start:string;end:string}
};
type Verdict="SUPPORTED"|"CONTRADICTED";
type State="REVISED"|"UNCHANGED"|"ESTABLISHED"|"REVIEW_REQUIRED"|"UNAVAILABLE";
export type BeliefRevision={version:"belief-revision-v1";state:State;reason:string;factKey:string|null;
 beforeVerdict:Verdict|null;afterVerdict:Verdict|null;beforeReceipt:string|null;afterReceipt:string|null;
 beforeArtifactId:string|null;afterArtifactId:string|null;beforeCutoffMs:number|null;afterCutoffMs:number|null;
 sampleRelative:true;probability:null;authorizesTrade:false};
const stamp=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=1e12&&v<=4102444800000;
const date=(v:unknown):v is string=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const filingDuration=(start:string,end:string,frequency:"ANNUAL"|"QUARTER")=>{
 const days=(Date.parse(end)-Date.parse(start))/86400000+1;
 return frequency==="ANNUAL"?days>=350&&days<=380:days>=65&&days<=115;
};
function propositionKey(p:Proposition):string|null{
 if(!p||typeof p.instrumentId!=="string"||p.instrumentId.length>180||/[\u0000-\u001f\u007f]/.test(p.instrumentId)||!p.period||compareClaimValue(p.operator,0,p.value)===null)return null;
 const t=p.period;
 switch(p.metric){
 case "CRYPTO_CLOSE":case "CRYPTO_RETURN_1H":case "CRYPTO_RETURN_24H":
  if(!/^spot:binance_us:(BTC|ETH|SOL)USDT$/.test(p.instrumentId)||p.unit!==(p.metric==="CRYPTO_CLOSE"?"USDT":"PERCENT")||
   t.kind!=="CLOSED_BAR"||!stamp(t.endMs)||t.endMs%3600000!==0||t.hours!==(p.metric==="CRYPTO_RETURN_24H"?24:1))return null;
  return JSON.stringify([p.instrumentId,p.metric,p.unit,t.kind,t.endMs,t.hours]);
 case "SEC_REVENUE":case "SEC_NET_INCOME":case "SEC_DILUTED_EPS":
  if(!/^(equity|depositary_receipt):/.test(p.instrumentId)||p.unit!==(p.metric==="SEC_DILUTED_EPS"?"USD_PER_SHARE":"USD")||
   t.kind!=="FILING"||!["ANNUAL","QUARTER"].includes(t.frequency)||!date(t.start)||!date(t.end)||!filingDuration(t.start,t.end,t.frequency)||Object.hasOwn(t,"accession"))return null;
  return JSON.stringify([p.instrumentId,p.metric,p.unit,t.kind,t.frequency,t.start,t.end]);
 default:return null;
 }
}
export function reviseFinancialBelief(p:Proposition,before:Archive,after:Archive):BeliefRevision{
 const blank:BeliefRevision={version:"belief-revision-v1",state:"UNAVAILABLE",reason:"INVALID_PROPOSITION",factKey:null,
  beforeVerdict:null,afterVerdict:null,beforeReceipt:null,afterReceipt:null,beforeArtifactId:null,afterArtifactId:null,beforeCutoffMs:null,afterCutoffMs:null,
  sampleRelative:true,probability:null,authorizesTrade:false};
 const key=propositionKey(p);if(!key)return blank;
 const memory=compareKnowledgeMemory(before,after);
 if(memory.state!=="COMPARED")return {...blank,factKey:key,reason:memory.reason};
 const base={...blank,factKey:key,beforeArtifactId:memory.beforeArtifactId,afterArtifactId:memory.afterArtifactId,
  beforeCutoffMs:memory.beforeCutoffMs,afterCutoffMs:memory.afterCutoffMs};
 const row=memory.rows.find(r=>r.key===key);
 if(!row)return {...base,reason:"NO_MATCHING_FACT"};
 if(row.state==="UNRESOLVED"||row.state==="IDENTITY_CONFLICT")return {...base,state:"REVIEW_REQUIRED",reason:row.state};
 const prior=row.beforeValue===null?null:compareClaimValue(p.operator,row.beforeValue,p.value);
 const next=row.afterValue===null?null:compareClaimValue(p.operator,row.afterValue,p.value);
 const historical={...base,beforeVerdict:prior,beforeReceipt:row.beforeReceipt};
 if(row.state==="NOT_IN_CURRENT_SAMPLE")return {...historical,state:"REVIEW_REQUIRED",reason:row.state};
 const current=after.snapshot.entries.find(e=>e.key===key)?.versions[0];
 if(!current||next===null)return {...historical,reason:"NO_CURRENT_FACT"};
 // Require genuinely newly available evidence for a changed verdict, changed
 // numeric basis or initial establishment; old selections are not new events.
 if((prior===null||prior!==next||row.state==="VALUE_CHANGED")&&(current.availableMs<=before.snapshot.cutoffMs||
   (prior!==null&&row.beforeReceipt===row.afterReceipt)))
  return {...historical,state:"REVIEW_REQUIRED",reason:"NO_NEW_EVIDENCE"};
 return {...historical,state:prior===null?"ESTABLISHED":prior===next?"UNCHANGED":"REVISED",
  reason:row.state,afterVerdict:next,afterReceipt:row.afterReceipt};
}
