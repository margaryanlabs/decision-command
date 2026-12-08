import {atlasConnectionFocus,type AtlasConnectionFocus} from "./veto-atlas-connection-focus.ts";
import type {EyeGlobalLensId} from "./eye-global-research.ts";
const OWNER=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const ATLAS_TOPICS=["MACRO","EQUITIES","RATES","FX","COMMODITIES","GEOPOLITICS","DIGITAL_ASSETS"] as const;
export const ATLAS_BOOKMARK_LIMIT=20;
type Store=Pick<Storage,"getItem"|"setItem">;
export type AtlasBookmark=AtlasConnectionFocus&{title:string;source:string;savedAt:number};
export type AtlasWatch={topics:EyeGlobalLensId[];bookmarks:AtlasBookmark[]};
type Result={ok:true;value:AtlasWatch}|{ok:false;reason:"INVALID"|"UNAVAILABLE"|"LIMIT"|"CONFLICT"};
export type AtlasWatchAction={kind:"topic";topic:EyeGlobalLensId;enabled:boolean}|{kind:"save";bookmark:AtlasBookmark}|{kind:"remove";url:string};
export function atlasWatchKey(owner:unknown):string|null{
 return typeof owner==="string"&&OWNER.test(owner)?"veto:atlas:watch:v1:"+owner.toLowerCase():null;
}
function isTopic(x:unknown):x is EyeGlobalLensId{return ATLAS_TOPICS.some(t=>t===x);}
function validBookmark(raw:unknown,now:number):raw is AtlasBookmark{
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return false;
 const v=raw as AtlasBookmark;
 const focus=atlasConnectionFocus(v);
 return Object.keys(v).sort().join(",")==="clock,id,observedAt,savedAt,source,title,url"&&!!focus&&focus.url===v.url&&
 typeof v.title==="string"&&v.title.trim().length>0&&v.title.length<=300&&
 typeof v.source==="string"&&v.source.trim().length>0&&v.source.length<=120&&
 Number.isSafeInteger(v.savedAt)&&v.savedAt>0&&v.savedAt<=now&&v.observedAt<=v.savedAt+60000;
}
export function makeAtlasBookmark(story:AtlasConnectionFocus&{title:string;source:string},now:number):AtlasBookmark|null{
 const focus=atlasConnectionFocus(story);
 if(!focus||!Number.isSafeInteger(now)||now<=0||now-focus.observedAt>7*86400000||
 typeof story.title!=="string"||typeof story.source!=="string")return null;
 const candidate={...focus,title:story.title.trim().slice(0,300),source:story.source.trim().slice(0,120),savedAt:now};
 return validBookmark(candidate,now)?candidate:null;
}
export function readAtlasWatch(store:Store,owner:unknown,now:number):Result{
 const key=atlasWatchKey(owner);
 if(!key||!Number.isSafeInteger(now)||now<=0)return {ok:false,reason:"INVALID"};
 try{
  const raw=store.getItem(key);
  if(raw===null)return {ok:true,value:{topics:[],bookmarks:[]}};
  if(raw.length>120000)return {ok:false,reason:"INVALID"};
  const v=JSON.parse(raw) as AtlasWatch;
  if(!v||typeof v!=="object"||Array.isArray(v)||Object.keys(v).sort().join(",")!=="bookmarks,topics"||
   !Array.isArray(v.topics)||v.topics.length>7||!v.topics.every(isTopic)||new Set(v.topics).size!==v.topics.length||
   !Array.isArray(v.bookmarks)||v.bookmarks.length>ATLAS_BOOKMARK_LIMIT||!v.bookmarks.every(b=>validBookmark(b,now))||
   new Set(v.bookmarks.map(b=>b.url)).size!==v.bookmarks.length)return {ok:false,reason:"INVALID"};
  return {ok:true,value:v};
 }catch{return {ok:false,reason:"UNAVAILABLE"};}
}
/** No cloud write or alert execution. Corrupt archives are not overwritten. */
export function mutateAtlasWatch(store:Store,owner:unknown,action:AtlasWatchAction,now:number):Result{
 const key=atlasWatchKey(owner);
 if(!key)return {ok:false,reason:"INVALID"};
 const result=readAtlasWatch(store,owner,now);
 if(!result.ok)return result;
 const {topics,bookmarks}=result.value;
 let next:AtlasWatch;
 if(action.kind==="topic"&&isTopic(action.topic)&&typeof action.enabled==="boolean"){
  next={topics:ATLAS_TOPICS.filter(t=>t===action.topic?action.enabled:topics.includes(t)),bookmarks};
 }else if(action.kind==="save"&&validBookmark(action.bookmark,now)&&action.bookmark.savedAt===now&&now-action.bookmark.observedAt<=7*86400000){
  if(bookmarks.some(b=>b.url===action.bookmark.url))return result;
  if(bookmarks.length>=ATLAS_BOOKMARK_LIMIT)return {ok:false,reason:"LIMIT"};
  next={topics,bookmarks:[action.bookmark,...bookmarks]};
 }else if(action.kind==="remove"&&typeof action.url==="string"){
  next={topics,bookmarks:bookmarks.filter(b=>b.url!==action.url)};
 }else return {ok:false,reason:"INVALID"};
 try{const raw=JSON.stringify(next);if(raw.length>120000)return {ok:false,reason:"LIMIT"};store.setItem(key,raw);return store.getItem(key)===raw?{ok:true,value:next}:{ok:false,reason:"CONFLICT"};}catch{return {ok:false,reason:"UNAVAILABLE"};}
}
