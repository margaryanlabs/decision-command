export const ASSETS=["BTCUSDT","ETHUSDT","SOLUSDT"] as const;
export type Asset=typeof ASSETS[number];
const TOOLS=["market","challenge","macro","memory","sentinel","microstructure"] as const;
type Tool=typeof TOOLS[number];
type Row=Record<string,unknown>;
export type Evidence={tool:Tool;payload:Row};
export type DeepResearch={version:"deep-research-v1";symbol:Asset;interval:"1h";locale:"ru"|"en";as_of_ms:number;evidence_fingerprint:string;status:"COMPLETE_SECTION_COVERAGE"|"PARTIAL_OR_UNAVAILABLE";sections:{tool:Tool;state:string}[];observed:number;historical:number;unavailable:number};
export type Reply={answer:string;mode:"RULE_BASED"|"LLM_ROUTED"|"RULE_BASED_FALLBACK";evidence:Evidence[];research?:DeepResearch};
/** Presentation only: never shorten an unknown receipt or change stored answer text. */
export function evidenceCitationIds(reply:Reply):string[]{
 return [...new Set(reply.evidence.flatMap(evidenceReceiptIds))];
}
/** A projected pair is a second source, not a raw digest or an arbitrary nested hash. */
function pairReceipt(p:Row):string|null{
 const relative=p["relative_performance"]!==undefined;
 if(relative&&p["correlation"]!==undefined)return null;
 const c=record(p[relative?"relative_performance":"correlation"]),calc=record(c?.["calculation_evidence"]);
 const anchor=record(p["context"])?.["instrument"],peer=c?.["peer"],end=p["observed_ms"],available=p["available_ms"],cutoff=c?.["as_of_ms"],known=calc?.["peer_available_ms"];
 const stamp=(v:unknown):v is number=>finite(v)&&Number.isSafeInteger(v)&&v>=1e12&&v<=4102444800000;
 if(!c||!calc||p["decision"]!=="WAIT"||p["risk_authority"]!==false||
 !ASSETS.includes(anchor as Asset)||!ASSETS.includes(peer as Asset)||peer===anchor||
 !receipt(p["evidence_id"])||!receipt(c["peer_evidence_id"])||c["peer_evidence_id"]===p["evidence_id"]||
 c["causal_attribution"]!==false||!stamp(end)||end%3600000!==0||!stamp(available)||!stamp(cutoff)||!stamp(known)||
 available<end||available>cutoff||known<end||known>cutoff||cutoff-end>=7200000||calc["anchor_available_ms"]!==available||
 !receipt(calc["anchor_raw_sha256"])||!receipt(calc["peer_raw_sha256"])||calc["window_return_method"]!=="SIMPLE_CLOSE_TO_CLOSE_PERCENT"||
 !Array.isArray(calc["windows"])||calc["windows"].length!==1)return null;
 const w=record(calc["windows"][0]),hours=w?.["hours"],left=w?.["left_return_pct"],right=w?.["right_return_pct"],gap=w?.["relative_return_pp"];
 if(!w||(hours!==24&&hours!==48)||w["samples"]!==hours||w["end_ms"]!==end||w["start_ms"]!==end-hours*3600000||
 !finite(left)||!finite(right)||left<=-100||right<=-100||!finite(gap)||gap!==left-right)return null;
 if(relative){
  if(c["version"]!=="native-relative-performance-v1"||calc["version"]!=="relative-return-calculation-v1"||
   c["state"]!==(gap===0?"TIED":"COMPARED")||c["higher_return_instrument"]!==(gap===0?null:gap>0?anchor:peer))return null;
 }else{
  const corr=w["correlation"],agreement=w["direction_agreement"];
  if(c["version"]!=="native-correlation-v1"||calc["version"]!=="cross-market-calculation-v1"||calc["correlation_method"]!=="PEARSON_HOURLY_LOG_RETURNS"||
   (corr!==null&&(!finite(corr)||Math.abs(corr)>1))||c["state"]!==(corr===null?"UNDEFINED_LOW_VARIANCE":"COMPUTED")||
   !finite(agreement)||agreement<0||agreement>1)return null;
 }
 return c["peer_evidence_id"];
}
/** Only receipt fields emitted by the existing server tools, never arbitrary nested hashes. */
export function evidenceReceiptIds(e:Evidence):string[]{
 const p=e.payload;
 if(p["state"]!=="OBSERVED"&&p["state"]!=="HISTORICAL_STALE")return [];
 const ids:unknown[]=[];
 if(e.tool==="market"||e.tool==="challenge"||e.tool==="memory")ids.push(p["evidence_id"]);
 if(e.tool==="market"&&p["state"]==="OBSERVED"){
  const c=record(p["observation_comparison"]),old=record(c?.["previous"]),end=p["observed_ms"],known=old?.["available_ms"];
  if(c?.["version"]==="market-observation-comparison-v1"&&(c["state"]==="COMPARED"||c["state"]==="BASELINE_CONFLICT")&&
   finite(end)&&Number.isSafeInteger(end)&&old?.["observed_ms"]===end-3600000&&
   finite(known)&&Number.isSafeInteger(known)&&known>=end-3600000&&known<end&&receipt(old["artifact_id"]))
   ids.push(old["evidence_id"]);
 }
 if(e.tool==="challenge"&&p["state"]==="OBSERVED")ids.push(pairReceipt(p));
 if(e.tool==="macro"){
  const facts=record(p["facts"]);
  for(const key of ["bls_cpi","ecb_fx","treasury_yields","sec_edgar"])ids.push(record(facts?.[key])?.["evidence_id"]);
 }
 if(e.tool==="microstructure"){
  const facts=record(record(p["context"])?.["facts"]);
  for(const key of ["depth","open_interest","funding"])ids.push(record(facts?.[key])?.["evidence_id"]);
 }
 if(e.tool==="sentinel"&&Array.isArray(p["watches"])&&p["watches"].length<=10){
  for(const w of p["watches"])ids.push(record(w)?.["last_evidence_id"]);
 }
 return [...new Set(ids.filter(receipt))];
}
export function answerCitationParts(reply:Reply):{text:string;source:number|null;id:string|null}[]{
 const ids=evidenceCitationIds(reply);
 return reply.answer.split(/(\[[a-f0-9]{64}\])/g).filter(Boolean).map(text=>{
  const id=text.slice(1,-1),n=ids.indexOf(id);
  return n>=0&&text==="["+id+"]"?{text,source:n+1,id}:{text,source:null,id:null};
 });
}

export const record=(v:unknown):Row|null=>v!==null&&typeof v==="object"&&!Array.isArray(v)?v as Row:null;
const finite=(v:unknown):v is number=>typeof v==="number"&&Number.isFinite(v);
const receipt=(v:unknown):v is string=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const missing=["UNAVAILABLE","NO_VERIFIED_OBSERVATION","NO_MEMORY","NO_MACRO_CONTEXT","NO_CURRENT_MACRO_CONTEXT","NOT_CONFIGURED","NO_WATCHES","NO_MICROSTRUCTURE"];
const RESEARCH_TOOLS=["market","challenge","macro","memory"] as const;
export function researchQuestion(draft:string,deep:boolean,locale:"ru"|"en"):string{
 const text=draft.trim();
 if(!deep||!text)return text;
 return (locale==="ru"?"Глубокое исследование: ":"Deep research: ")+text;
}
function decodeResearch(input:unknown,asset:Asset,evidence:Evidence[]):DeepResearch|null{
 const r=record(input);
 if(!r||r["version"]!=="deep-research-v1"||r["symbol"]!==asset||r["interval"]!=="1h"||
 (r["locale"]!=="ru"&&r["locale"]!=="en")||!receipt(r["evidence_fingerprint"])||
 !finite(r["as_of_ms"])||!Number.isSafeInteger(r["as_of_ms"])||r["as_of_ms"]<1e12||r["as_of_ms"]>4102444800000||
 !Array.isArray(r["sections"])||r["sections"].length!==4||evidence.length!==4)return null;
 const cutoff=r["as_of_ms"];
 const sections:DeepResearch["sections"]=[];
 let commonIdentity:string|undefined;
 for(let i=0;i<RESEARCH_TOOLS.length;i++){
  const tool=RESEARCH_TOOLS[i]!,row=record(r["sections"][i]),ev=evidence[i];
  if(!row||!ev||row["tool"]!==tool||ev.tool!==tool||typeof row["state"]!=="string"||row["state"]!==ev.payload["state"])return null;
  const state=row["state"];
  if((state==="OBSERVED"||state==="HISTORICAL_STALE")&&tool!=="macro"){
   const p=ev.payload,obs=p["observed_ms"],available=p["available_ms"];
   if(!finite(obs)||!finite(available)||!Number.isSafeInteger(obs)||!Number.isSafeInteger(available)||obs<1e12||obs%3600000!==0||
   available>cutoff||!receipt(p["artifact_id"])||state!==(cutoff-obs<7200000?"OBSERVED":"HISTORICAL_STALE"))return null;
   // Mirror the server reconciliation: all available common sections must refer to one snapshot.
   const identity=JSON.stringify([p["evidence_id"],p["artifact_id"],obs,available,state]);
   if(commonIdentity!==undefined&&commonIdentity!==identity)return null;
   commonIdentity=identity;
  }
  sections.push({tool,state});
 }
 const observed=sections.filter(s=>s.state==="OBSERVED").length,historical=sections.filter(s=>s.state==="HISTORICAL_STALE").length,unavailable=4-observed-historical;
 const status=observed===4?"COMPLETE_SECTION_COVERAGE":"PARTIAL_OR_UNAVAILABLE";
 if(r["observed"]!==observed||r["historical"]!==historical||r["unavailable"]!==unavailable||r["status"]!==status)return null;
 return {version:"deep-research-v1",symbol:asset,interval:"1h",locale:r["locale"],as_of_ms:cutoff,evidence_fingerprint:r["evidence_fingerprint"],status,sections,observed,historical,unavailable};
}
export function researchExport(reply:Reply):string|null{
 if(!reply.research)return null;
 const result=JSON.stringify({version:"veto-deep-research-export-v1",research:reply.research,answer:reply.answer,
 evidence:reply.evidence,decision:"WAIT",quality_claim:"NOT_ESTABLISHED",grants_execution_authority:false},null,2);
 return result.length<=600000?result:null;
}
export function decodeReply(input:unknown,asset:Asset):Reply|null{
 const r=record(input);
 if(!r||r["version"]!=="contextual-agent-v1"||r["decision"]!=="WAIT"||r["grants_execution_authority"]!==false||
 r["quality_claim"]!=="NOT_ESTABLISHED"||typeof r["answer"]!=="string"||!r["answer"].trim()||r["answer"].length>16000||
 !["RULE_BASED","LLM_ROUTED","RULE_BASED_FALLBACK"].includes(String(r["mode"]))||!Array.isArray(r["evidence"])||r["evidence"].length<1||r["evidence"].length>6)return null;
 const seen=new Set<string>();
 for(const item of r["evidence"]){
  const row=record(item),p=record(row?.["payload"]),tool=row?.["tool"];
  if(typeof tool!=="string"||!TOOLS.includes(tool as Tool)||seen.has(tool)||!p||typeof p["state"]!=="string")return null;
  seen.add(tool);
  if(missing.includes(p["state"])){if(Object.keys(p).length!==1)return null;continue;}
  if(!["OBSERVED","HISTORICAL_STALE"].includes(p["state"]))return null;
  if(["market","challenge","memory"].includes(tool)){
   if(record(p["context"])?.["instrument"]!==asset||!receipt(p["evidence_id"])||!finite(p["observed_ms"])||!finite(p["available_ms"])||
     p["observed_ms"]<=0||p["available_ms"]<p["observed_ms"]||p["available_ms"]>8640000000000000)return null;
  }
  if(tool==="microstructure"&&record(p["context"])?.["symbol"]!==asset)return null;
  if(tool==="sentinel"&&record(p["scope"])?.["instrument"]!==asset)return null;
 }
 const evidence=r["evidence"] as Evidence[];
 const research=r["research"]===undefined?undefined:decodeResearch(r["research"],asset,evidence);
 if(research===null||(research&&(r["mode"]!=="RULE_BASED"||r["llm_calls_attempted"]!==0)))return null;
 return {answer:r["answer"],mode:r["mode"] as Reply["mode"],evidence,...(research?{research}:{})};
}
export function marketRange(reply:Reply){
 const p=reply.evidence.find(x=>x.tool==="market")?.payload;
 if(!p||!["OBSERVED","HISTORICAL_STALE"].includes(String(p["state"])))return null;
 const f=record(p["facts"]); if(!f)return null;
 const low=f["range_low_24h"],high=f["range_high_24h"],close=f["close"];
 if(!finite(low)||!finite(high)||!finite(close)||low<=0||high<low||close<low||close>high||!finite(p["observed_ms"]))return null;
 return {low,high,close,position:high===low?50:(close-low)/(high-low)*100,observedMs:p["observed_ms"],stale:p["state"]==="HISTORICAL_STALE"};
}
/** Evidence-first overview. Counts refer to requested sections, never independent sources. */
export function replyOverview(reply:Reply){
 const observed=reply.evidence.filter(e=>e.payload["state"]==="OBSERVED").length;
 const historical=reply.evidence.filter(e=>e.payload["state"]==="HISTORICAL_STALE").length;
 const unavailable=reply.evidence.length-observed-historical;
 const market=reply.evidence.find(e=>e.tool==="market")?.payload;
 const range=marketRange(reply),facts=record(market?.["facts"]);
 const h=facts?.["return_1h_pct"],day=facts?.["return_24h_pct"];
 const snapshot=range&&facts&&finite(h)&&finite(day)&&h>=-100&&day>=-100&&
 Number.isSafeInteger(range.observedMs)&&range.observedMs>0&&range.observedMs<=8640000000000000?
 {close:range.close,return1h:h,return24h:day,observedMs:range.observedMs,stale:range.stale}:null;
 return {observed,historical,unavailable,total:reply.evidence.length,snapshot};
}
/** Preserve the exact stored answer, rendering paragraph boundaries without interpreting HTML. */
export function answerParagraphs(reply:Reply){
 return reply.answer.split(/\r?\n[\t ]*\r?\n+/).filter(text=>text.trim()).map(answer=>answerCitationParts({...reply,answer}));
}
export function prepareQuestion(question:string,previous?:string):string|null{
 const current=question.trim();
 if(current.length<3||current.length>1600)return null;
 if(!previous)return current;
 const combined="Previous question / Предыдущий вопрос: "+previous.trim()+"\nCurrent question / Текущий вопрос: "+current;
 return combined.length<=1600?combined:null;
}

/** Explicit, scoped context: never carry previous text between instruments or languages. */
export function previousDialogueTurn<T extends {id:number;asset:Asset;locale:"ru"|"en";question:string;reply:Reply|null;error:boolean;pending:boolean}>(turns:readonly T[],asset:Asset,locale:"ru"|"en"):T|undefined{
 return [...turns].reverse().find(t=>t.asset===asset&&t.locale===locale&&t.reply!==null&&!t.error&&!t.pending);
}
export function followupSuggestions(reply:Reply,locale:"ru"|"en"):string[]{
 const ru=locale==="ru",tr=(en:string,russian:string)=>ru?russian:en;
 const has=(tool:Tool)=>reply.evidence.some(e=>e.tool===tool&&(e.payload["state"]==="OBSERVED"||e.payload["state"]==="HISTORICAL_STALE"));
 const prompts:string[]=[];
 if(has("market"))prompts.push(tr("What changed in the market?","Что изменилось на рынке?"));
 if(has("challenge"))prompts.push(tr("Which scenario conditions matter?","Какие условия сценария важны?"));
 if(has("memory"))prompts.push(tr("Review the recorded hypothesis outcomes","Разбери результаты гипотез"));
 if(!has("challenge"))prompts.push(tr("Challenge the hypothesis and risks","Проверь гипотезу и риски"));
 if(!has("memory"))prompts.push(tr("Review financial memory","Проверь финансовую память"));
 return prompts.slice(0,3);
}

export type SavedConversation={id:string;updatedAt:string;count:number};
export type SavedTurn={id:number;asset:Asset;locale:"ru"|"en";question:string;reply:Reply|null;error:boolean;pending:boolean;archived:boolean};
const uuid=(v:unknown):v is string=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const date=(v:unknown):v is string=>typeof v==="string"&&v.length<=40&&Number.isFinite(Date.parse(v));
export function decodeConversationList(input:unknown):SavedConversation[]|null{
 const r=record(input);
 if(!r||r["version"]!=="ai-dialogue-v1"||!Array.isArray(r["conversations"])||r["conversations"].length>40)return null;
 const out:SavedConversation[]=[],seen=new Set<string>();
 for(const raw of r["conversations"]){
  const x=record(raw);if(!x)return null;
  const id=x["conversation_id"],updatedAt=x["updated_at"],count=x["turns"];
  if(!uuid(id)||seen.has(id)||!date(updatedAt)||typeof count!=="number"||!Number.isInteger(count)||count<1||count>20)return null;
  seen.add(id);out.push({id,updatedAt,count});
 }
 return out;
}
export function decodeConversation(input:unknown,id:string):SavedTurn[]|null{
 const r=record(input);
 if(!r||!uuid(id)||r["version"]!=="ai-dialogue-v1"||r["conversation_id"]!==id||!Array.isArray(r["turns"])||r["turns"].length>20)return null;
 const out:SavedTurn[]=[],seen=new Set<string>();
 for(const raw of r["turns"]){
  const x=record(raw);if(!x)return null;
  const request=x["request_id"],ordinal=x["ordinal"],asset=x["symbol"],locale=x["locale"],question=x["question"],state=x["state"];
  if(!uuid(request)||seen.has(request)||ordinal!==out.length+1||typeof asset!=="string"||!ASSETS.includes(asset as Asset)||
    (locale!=="ru"&&locale!=="en")||typeof question!=="string"||question.trim().length<3||question.length>1600||!date(x["created_at"])||
    !["pending","complete","failed"].includes(String(state)))return null;
  const reply=state==="complete"?decodeReply(x["reply"],asset as Asset):null;
  if((state==="complete"&&!reply)||(state!=="complete"&&x["reply"]!==null))return null;
  seen.add(request);out.push({id:out.length+1,asset:asset as Asset,locale,question,reply,error:state!=="complete",pending:false,archived:true});
 }
 return out;
}

export type Candle={time:number;open:number;high:number;low:number;close:number;volume:number};
export function verifiedCandles(reply:Reply):{bars:Candle[];observedMs:number;evidenceId:string;stale:boolean}|null{
 const p=reply.evidence.find(e=>e.tool==="market")?.payload;
 if(!p||!["OBSERVED","HISTORICAL_STALE"].includes(String(p["state"])))return null;
 const chart=record(p["candles"]),facts=record(p["facts"]);
 if(!chart||!facts||chart["version"]!=="verified-candles-v1"||!receipt(chart["evidence_id"])||
 chart["evidence_id"]!==p["evidence_id"]||!finite(chart["observed_ms"])||chart["observed_ms"]!==p["observed_ms"]||
 !Array.isArray(chart["bars"])||chart["bars"].length<24||chart["bars"].length>64)return null;
 const bars:Candle[]=[];
 for(const row of chart["bars"]){
  if(!Array.isArray(row)||row.length!==6||!row.every(finite))return null;
  const [time,open,high,low,close,volume]=row as [number,number,number,number,number,number];
  const last=bars.at(-1);
  if(!Number.isSafeInteger(time)||time<1e12||time%3600000!==0||(last&&time!==last.time+3600000)||
   Math.min(open,high,low,close)<=0||high>1e12||low>Math.min(open,close)||high<Math.max(open,close)||volume<0)return null;
  bars.push({time,open,high,low,close,volume});
 }
 const last=bars.at(-1),recent=bars.slice(-24);
 if(!last||last.time+3600000!==chart["observed_ms"]||last.close!==facts["close"]||
 Math.min(...recent.map(b=>b.low))!==facts["range_low_24h"]||Math.max(...recent.map(b=>b.high))!==facts["range_high_24h"])return null;
 return {bars,observedMs:chart["observed_ms"],evidenceId:chart["evidence_id"],stale:p["state"]==="HISTORICAL_STALE"};
}

/** Select only a candle actually present in the displayed verified window. */
export function candleIndexAtFraction(fraction:number,count:number):number|null{
 if(!Number.isFinite(fraction)||fraction<0||fraction>1||!Number.isInteger(count)||count<1||count>64)return null;
 return Math.min(count-1,Math.floor(fraction*count));
}
export function moveCandleSelection(bars:readonly Candle[],selectedTime:number|null,step:-1|1):number|null{
 if(!bars.length||(step!==-1&&step!==1))return null;
 const i=selectedTime===null?bars.length-1:bars.findIndex(b=>b.time===selectedTime);
 const next=Math.max(0,Math.min(bars.length-1,(i<0?bars.length-1:i)+step));
 return bars[next]?.time??null;
}
