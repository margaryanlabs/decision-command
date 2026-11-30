export const ASSETS=["BTCUSDT","ETHUSDT","SOLUSDT"] as const;
export type Asset=typeof ASSETS[number];
const TOOLS=["market","challenge","macro","memory","sentinel","microstructure"] as const;
type Tool=typeof TOOLS[number];
type Row=Record<string,unknown>;
export type Evidence={tool:Tool;payload:Row};
export type Reply={answer:string;mode:"RULE_BASED"|"LLM_ROUTED"|"RULE_BASED_FALLBACK";evidence:Evidence[]};
export const record=(v:unknown):Row|null=>v!==null&&typeof v==="object"&&!Array.isArray(v)?v as Row:null;
const finite=(v:unknown):v is number=>typeof v==="number"&&Number.isFinite(v);
const receipt=(v:unknown):v is string=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const missing=["UNAVAILABLE","NO_VERIFIED_OBSERVATION","NO_MEMORY","NO_MACRO_CONTEXT","NO_CURRENT_MACRO_CONTEXT","NOT_CONFIGURED","NO_WATCHES","NO_MICROSTRUCTURE"];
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
 return {answer:r["answer"],mode:r["mode"] as Reply["mode"],evidence:r["evidence"] as Evidence[]};
}
export function marketRange(reply:Reply){
 const p=reply.evidence.find(x=>x.tool==="market")?.payload;
 if(!p||!["OBSERVED","HISTORICAL_STALE"].includes(String(p["state"])))return null;
 const f=record(p["facts"]); if(!f)return null;
 const low=f["range_low_24h"],high=f["range_high_24h"],close=f["close"];
 if(!finite(low)||!finite(high)||!finite(close)||low<=0||high<low||close<low||close>high||!finite(p["observed_ms"]))return null;
 return {low,high,close,position:high===low?50:(close-low)/(high-low)*100,observedMs:p["observed_ms"],stale:p["state"]==="HISTORICAL_STALE"};
}
export function prepareQuestion(question:string,previous?:string):string|null{
 const current=question.trim();
 if(current.length<3||current.length>1600)return null;
 if(!previous)return current;
 const combined="Previous question / Предыдущий вопрос: "+previous.trim()+"\nCurrent question / Текущий вопрос: "+current;
 return combined.length<=1600?combined:null;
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
