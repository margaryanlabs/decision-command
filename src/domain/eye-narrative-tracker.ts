import {EYE_SOURCE_REGISTRY,readEyeSourceReceipts,eyeTopic,type EyeHeadline,type EyeSourceReceipt,type EyeSourceId,type EyeTopic} from "./eye-lite-context.ts";

const TOPICS:readonly EyeTopic[]=["MACRO","CRYPTO","ENERGY","GEOPOLITICS","EQUITIES","GENERAL"];
export type EyeNarrativeSourceSample={id:EyeSourceId;status:"READY"|"EMPTY"|"UNAVAILABLE"|"INCONSISTENT";checkedAt:number;acceptedCount:number|null;uniqueCount:number|null;topics:Record<EyeTopic,number>|null};
export type EyeNarrativeSnapshot={asOf:number;sampling:"BOUNDED_ADAPTER_OUTPUT";sources:EyeNarrativeSourceSample[];publicOpinionMeasured:false};
const newsSource=(id:EyeSourceId)=>EYE_SOURCE_REGISTRY[id].kind!=="SOCIAL"&&EYE_SOURCE_REGISTRY[id].kind!=="CRYPTO_INDEX";
const counts=():Record<EyeTopic,number>=>({MACRO:0,CRYPTO:0,ENERGY:0,GEOPOLITICS:0,EQUITIES:0,GENERAL:0});
/** Aggregate before the cross-adapter presentation cap. No URLs, headlines,
 * article bodies, authors or personal data are retained in this projection. */
export function buildEyeNarrativeSnapshot(items:readonly EyeHeadline[],receipts:readonly EyeSourceReceipt[],asOf:number):EyeNarrativeSnapshot|null{
  if(!Number.isSafeInteger(asOf)||asOf<=0||!Array.isArray(items)||items.length>1000)return null;
  const verified=readEyeSourceReceipts(receipts,asOf);
  if(!verified.length||verified.length!==receipts.length)return null;
  const sources:EyeNarrativeSourceSample[]=[];
  for(const receipt of verified.filter(r=>newsSource(r.id))){
    const rows=items.filter(i=>i.sourceAdapterId===receipt.id);
    const sample:EyeNarrativeSourceSample={id:receipt.id,status:receipt.status,checkedAt:receipt.checkedAt,acceptedCount:receipt.acceptedCount,uniqueCount:null,topics:null};
    if(receipt.status==="UNAVAILABLE"){if(rows.length)sample.status="INCONSISTENT";sources.push(sample);continue;}
    const topics=counts(),unique=new Map<string,EyeTopic>();
    let valid=rows.length===receipt.acceptedCount;
    for(const item of rows){
      try{
        const url=new URL(item.url);url.hash="";
        if(url.protocol!=="https:"||url.username||url.password||!item.title.trim()||item.ingestedAt!==receipt.checkedAt||
          !Number.isSafeInteger(item.publishedAt)||item.publishedAt<=0||item.publishedAt>receipt.checkedAt||
          (item.timestampBasis!=="PUBLISHER_PUBLISHED"&&item.timestampBasis!=="INDEX_FIRST_SEEN")){valid=false;break;}
        const topic=eyeTopic(item.title).topic;
        const previous=unique.get(url.href);
        if(previous!==undefined&&previous!==topic){valid=false;break;}
        unique.set(url.href,topic);
      }catch{valid=false;break;}
    }
    if(valid){
      for(const topic of unique.values())topics[topic]++;
      sample.uniqueCount=unique.size;sample.topics=topics;
    }else sample.status="INCONSISTENT";
    sources.push(sample);
  }
  return {asOf,sampling:"BOUNDED_ADAPTER_OUTPUT",sources:sources.sort((a,b)=>a.id.localeCompare(b.id)),publicOpinionMeasured:false};
}
/** Process-local aggregate history. No rights expansion or durable archive. */
export function createEyeNarrativeTracker(limit=256){
  if(!Number.isSafeInteger(limit)||limit<1||limit>256)throw Error("Invalid narrative retention");
  const records:EyeNarrativeSnapshot[]=[];
  function record(items:readonly EyeHeadline[],receipts:readonly EyeSourceReceipt[],asOf:number):boolean{
    if(!Number.isSafeInteger(asOf)||asOf<=0||asOf<=(records.at(-1)?.asOf??0))return false;
    // Retain unavailable attempts as barriers, not as successful samples.
    // Otherwise adjacent-history consumers silently bridge a collection gap.
    const snapshot=buildEyeNarrativeSnapshot(items,receipts,asOf);
    const entry:EyeNarrativeSnapshot=snapshot??{asOf,sampling:"BOUNDED_ADAPTER_OUTPUT",sources:[],publicOpinionMeasured:false};
    records.push(entry);if(records.length>limit)records.shift();
    return entry.sources.some(s=>s.topics!==null);
  }
  function read(asOf:number):EyeNarrativeSnapshot[]{
    if(!Number.isSafeInteger(asOf)||asOf<=0)return [];
    return structuredClone(records.filter(r=>r.asOf<=asOf));
  }
  return {record,read};
}
