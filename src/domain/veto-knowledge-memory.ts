import type {KnowledgeSnapshot} from "./veto-financial-knowledge";

/** Compare two replay-verified public knowledge snapshots from the existing
 * immutable archive. Not a replacement for financial_memory.py (hypothesis
 * lifecycle) or council_memory.py (actor-scoped research archive).
 * Server must resolve and verify both artifact hashes before invocation.
 * Absence from a bounded snapshot is never deletion or falsification.
 */
type ArchivedKnowledge={artifactId:string;completedMs:number;snapshot:KnowledgeSnapshot};
type Fact=KnowledgeSnapshot["entries"][number]["versions"][number];
type Change="NEWLY_OBSERVED"|"NOT_IN_CURRENT_SAMPLE"|"UNCHANGED"|"RECEIPT_CHANGED"|"VALUE_CHANGED"|"UNRESOLVED"|"IDENTITY_CONFLICT";
type Row={key:string;state:Change;beforeReceipt:string|null;afterReceipt:string|null;beforeValue:number|null;afterValue:number|null;delta:number|null};
export type KnowledgeMemory={version:"financial-knowledge-memory-v1";state:"COMPARED"|"UNAVAILABLE";reason:string;
 beforeArtifactId:string|null;afterArtifactId:string|null;beforeCutoffMs:number|null;afterCutoffMs:number|null;rows:Row[];
 sampleOnly:true;predictiveSkill:null;authorizesTrade:false};
const stamp=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=1e12&&v<=4102444800000;
const hash=(v:unknown):v is string=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const text=(v:unknown):v is string=>typeof v==="string"&&v.length>0&&v.length<=1024&&!/[\u0000-\u001f\u007f]/.test(v);
const date=(v:unknown):v is string=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const hour=3600000;
const filingDuration=(start:string,end:string,frequency:"ANNUAL"|"QUARTER")=>{
 const days=(Date.parse(end)-Date.parse(start))/86400000+1;
 return frequency==="ANNUAL"?days>=350&&days<=380:days>=65&&days<=115;
};
function validFact(f:Fact,key:string,cutoff:number):boolean{
 if(!f||f.key!==key||!text(f.instrumentId)||!text(f.source)||!hash(f.receiptId)||
  typeof f.value!=="number"||!Number.isFinite(f.value)||!stamp(f.observedMs)||!stamp(f.availableMs)||
  f.observedMs>f.availableMs||f.availableMs>cutoff||!f.period)return false;
 const p=f.period;
 if(p.kind==="CLOSED_BAR"){
  if(!/^spot:binance_us:(BTC|ETH|SOL)USDT$/.test(f.instrumentId)||f.source!=="binance_us_spot_klines"||
   !["CRYPTO_CLOSE","CRYPTO_RETURN_1H","CRYPTO_RETURN_24H"].includes(f.metric)||
   f.unit!==(f.metric==="CRYPTO_CLOSE"?"USDT":"PERCENT")||
   p.endMs!==f.observedMs||f.observedMs%hour!==0||cutoff-f.observedMs>=2*hour||
   p.hours!==(f.metric==="CRYPTO_RETURN_24H"?24:1)||
   (f.metric==="CRYPTO_CLOSE"?f.value<=0:f.value<=-100))return false;
 }else if(p.kind==="FILING"){
  if(!/^(equity|depositary_receipt):/.test(f.instrumentId)||f.source!=="SEC_EDGAR"||
   !["SEC_REVENUE","SEC_NET_INCOME","SEC_DILUTED_EPS"].includes(f.metric)||
   f.unit!==(f.metric==="SEC_DILUTED_EPS"?"USD_PER_SHARE":"USD")||
   !["ANNUAL","QUARTER"].includes(p.frequency)||!date(p.start)||!date(p.end)||!filingDuration(p.start,p.end,p.frequency)||
   Date.parse(p.end)+86400000>f.availableMs||
   typeof p.accession!=="string"||!/^\d{10}-\d{2}-\d{6}$/.test(p.accession))return false;
 }else return false;
 const logical=JSON.stringify([f.instrumentId,f.metric,f.unit,p.kind,...(p.kind==="CLOSED_BAR"?[p.endMs,p.hours]:[p.frequency,p.start,p.end])]);
 return logical===key&&f.revisionKey===JSON.stringify([key,p.kind==="FILING"?p.accession:null,f.receiptId]);
}
function index(a:ArchivedKnowledge){
 const s=a?.snapshot;
 if(!hash(a?.artifactId)||!stamp(a?.completedMs)||s?.version!=="financial-knowledge-v1"||
  s.authorizesTrade!==false||!stamp(s.cutoffMs)||s.cutoffMs>a.completedMs||
  !Array.isArray(s.entries)||s.entries.length>1024)return null;
 const out=new Map<string,{fact:Fact|null;unresolved:boolean}>();
 let count=0,conflicts=0,multipleRevisions=0,usable=0;
 for(const e of s.entries){
  if(!e||!text(e.key)||out.has(e.key)||!Array.isArray(e.versions)||
   (count+=e.versions.length)>1024||!Array.from(e.versions).every(f=>validFact(f,e.key,s.cutoffMs))||
   new Set(e.versions.map(f=>f.revisionKey)).size!==e.versions.length)return null;
  if(e.state==="OBSERVED"&&e.versions.length===1&&e.selectedRevisionKey===e.versions[0]?.revisionKey){
   usable++;
   out.set(e.key,{fact:e.versions[0]!,unresolved:false});
  }else if(((e.state==="MULTIPLE_REVISIONS"&&e.versions.length>=2)||e.state==="CONFLICT")&&e.selectedRevisionKey===null){
   if(e.state==="CONFLICT")conflicts++;else multipleRevisions++;
   out.set(e.key,{fact:null,unresolved:true});
  }else return null;
 }
 // Reconcile archive summary with the builder's bounded inventory.
 if(!Number.isSafeInteger(s.rejected)||s.rejected<0||count+s.rejected+2*conflicts>1024||
  s.conflicts!==conflicts||s.multipleRevisions!==multipleRevisions)return null;
 const expected=!out.size?"UNAVAILABLE":usable&&!s.rejected&&!conflicts&&!multipleRevisions?"READY":"PARTIAL";
 if(s.state!==expected)return null;
 return out;
}
export function compareKnowledgeMemory(before:ArchivedKnowledge,after:ArchivedKnowledge):KnowledgeMemory{
 const blank:KnowledgeMemory={version:"financial-knowledge-memory-v1",state:"UNAVAILABLE",reason:"INVALID_ARCHIVE",
  beforeArtifactId:null,afterArtifactId:null,beforeCutoffMs:null,afterCutoffMs:null,rows:[],sampleOnly:true,predictiveSkill:null,authorizesTrade:false};
 const a=index(before),b=index(after);
 if(!a||!b)return blank;
 if(before.artifactId===after.artifactId||before.snapshot.cutoffMs>=after.snapshot.cutoffMs||
  before.completedMs>after.snapshot.cutoffMs)return {...blank,reason:"NON_SEQUENTIAL_ARCHIVES"};
 const rows:Row[]=[];
 for(const key of [...new Set([...a.keys(),...b.keys()])].sort()){
  const x=a.get(key),y=b.get(key),p=x?.fact,q=y?.fact;
  let state:Change="UNRESOLVED",delta:number|null=null;
  if(x?.unresolved||y?.unresolved)state="UNRESOLVED";
  else if(!x&&q)state="NEWLY_OBSERVED";
  else if(p&&!y)state="NOT_IN_CURRENT_SAMPLE";
  else if(p&&q){
   if(p.revisionKey===q.revisionKey){
    state=p.value===q.value&&p.source===q.source&&p.availableMs===q.availableMs&&p.observedMs===q.observedMs?"UNCHANGED":"IDENTITY_CONFLICT";
   }else if(q.availableMs<p.availableMs||q.source!==p.source)state="UNRESOLVED";
   else if(p.value===q.value)state="RECEIPT_CHANGED";
   else if(Number.isFinite(q.value-p.value)){state="VALUE_CHANGED";delta=q.value-p.value;}
  }
  const visible=state!=="IDENTITY_CONFLICT"&&state!=="UNRESOLVED";
  rows.push({key,state,beforeReceipt:visible?p?.receiptId??null:null,afterReceipt:visible?q?.receiptId??null:null,
   beforeValue:visible?p?.value??null:null,afterValue:visible?q?.value??null:null,delta});
 }
 return {...blank,state:"COMPARED",reason:"NONE",beforeArtifactId:before.artifactId,afterArtifactId:after.artifactId,
  beforeCutoffMs:before.snapshot.cutoffMs,afterCutoffMs:after.snapshot.cutoffMs,rows};
}
