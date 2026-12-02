import {readEyeSourceReceipts,EYE_SOURCE_REGISTRY,type EyeLiveContext} from "./eye-lite-context.ts";
export type CouncilHeadline={id:string;title:string;source:string;url:string;observedAt:string;clock:"PUBLISHER_PUBLISHED"|"INDEX_FIRST_SEEN"};
export type CouncilGeopolitics={status:"NOT_REQUESTED"|"UNAVAILABLE"|"EMPTY"|"OBSERVED";headlines:CouncilHeadline[]};
const topical=/\b(?:sanctions?|tariffs?|trade wars?|export (?:ban|controls?)|ceasefire|geopolitic(?:al|s)?|shipping disruption|embargo(?:es)?|conflicts?|wars?)\b|санкци|геополитик|конфликт|пошлин|эмбарго|перемири|запрет.{0,15}экспорт/i;
export function projectCouncilGeopolitics(context:EyeLiveContext|null,now:number):CouncilGeopolitics{
  if(!context||!Number.isSafeInteger(now)||!Number.isSafeInteger(context.asOf)||context.asOf>now||now-context.asOf>600000||context.sources.news==="UNAVAILABLE")return {status:"UNAVAILABLE",headlines:[]};
  if(context.sources.news!=="READY")return {status:"EMPTY",headlines:[]};
  const receipts=readEyeSourceReceipts(context.sourceReceipts,context.asOf);
  const headlines:CouncilHeadline[]=[],urls=new Set<string>(),titles=new Set<string>(),hosts=new Map<string,number>();
  for(const h of context.news.filter(x=>x&&typeof x.title==="string"&&Number.isSafeInteger(x.publishedAt)).sort((a,b)=>b.publishedAt-a.publishedAt)){
    if(h.publishedAt>context.asOf)continue;
    if(context.sourceReceipts!==undefined){
      const receipt=receipts.find(r=>r.id===h.sourceAdapterId&&r.status==="READY"&&r.checkedAt===h.ingestedAt);
      if(!receipt||EYE_SOURCE_REGISTRY[receipt.id].kind==="SOCIAL"||EYE_SOURCE_REGISTRY[receipt.id].kind==="CRYPTO_INDEX"||typeof h.ingestedAt!=="number"||h.publishedAt>h.ingestedAt)continue;
    }
    if(!topical.test(h.title)||h.title.trim().length<8||h.title.length>210||!Number.isSafeInteger(h.publishedAt)||h.publishedAt>now||now-h.publishedAt>172800000||(h.timestampBasis!=="PUBLISHER_PUBLISHED"&&h.timestampBasis!=="INDEX_FIRST_SEEN"))continue;
    try{
      const url=new URL(h.url);
      if(url.protocol!=="https:"||url.username||url.password||url.port||url.href.length>512||!/^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}$/i.test(url.hostname)||/\.(?:local|internal|localhost|test|invalid)$/i.test(url.hostname))continue;
      url.hash="";url.search="";
      const title=h.title.replace(/[\u0000-\u001f\u007f]/g," ").trim(),key=title.toLowerCase().replace(/\s+/g," ");
      const host=url.hostname.replace(/^www\./,"");
      if(urls.has(url.href)||titles.has(key)||(hosts.get(host)??0)>=2)continue;
      urls.add(url.href);titles.add(key);hosts.set(host,(hosts.get(host)??0)+1);
      headlines.push({id:"GEO_"+(headlines.length+1),title,source:host,url:url.href,observedAt:new Date(h.publishedAt).toISOString(),clock:h.timestampBasis});
      if(headlines.length>=6)break;
    }catch{continue;}
  }
  return {status:headlines.length?"OBSERVED":"EMPTY",headlines};
}
