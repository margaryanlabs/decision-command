import type {EyeGlobalDesk,EyeGlobalLensId,EyeResearchEvidence} from "./eye-global-research.ts";

export type AtlasStory=EyeResearchEvidence&{lenses:EyeGlobalLensId[]};
/** A projection of the existing source-checked desk, not world-event verification.
 * Exact canonical publication URLs deduplicate across lenses. No inferred impact. */
export function atlasStream(desk:EyeGlobalDesk,now:number,topic:EyeGlobalLensId|"ALL"="ALL"):AtlasStory[]{
 if(!Number.isSafeInteger(now)||now<=0||!desk.sourceIsFresh||desk.sourceObservedAt===null||
  !Number.isSafeInteger(desk.sourceObservedAt)||desk.sourceObservedAt<=0||
  desk.sourceObservedAt>now+60000||now-desk.sourceObservedAt>900000)return [];
 const items=new Map<string,AtlasStory>();
 for(const lane of desk.lanes){
  if(lane.evidenceState!=="CURRENT")continue;
  for(const item of lane.publishedEvidence){
   if((item.clock!=="PUBLISHER_PUBLISHED"&&item.clock!=="INDEX_FIRST_SEEN")||
    !Number.isSafeInteger(item.observedAt)||item.observedAt<=0||item.observedAt>now+60000||
    now-item.observedAt>7*86400000)continue;
   let url:URL;
   try{url=new URL(item.url);}catch{continue;}
   if(url.protocol!=="https:"||url.username||url.password)continue;
   url.hash="";
   const key=url.href;
   const previous=items.get(key);
   if(previous){
    if(!previous.lenses.includes(lane.id))previous.lenses.push(lane.id);
    if(previous.clock==="INDEX_FIRST_SEEN"&&item.clock==="PUBLISHER_PUBLISHED")
     items.set(key,{...item,url:key,lenses:previous.lenses});
   }else items.set(key,{...item,url:key,lenses:[lane.id]});
  }
 }
 return [...items.values()].filter(item=>topic==="ALL"||item.lenses.includes(topic))
  .sort((a,b)=>b.observedAt-a.observedAt||a.url.localeCompare(b.url)).slice(0,20);
}
