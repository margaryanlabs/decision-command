/** In-memory navigation intent only; no proof of publication, market or causality. */
export type AtlasConnectionFocus={
 id:string;url:string;observedAt:number;
 clock:"PUBLISHER_PUBLISHED"|"INDEX_FIRST_SEEN";
};
function canonical(raw:unknown):string|null{
 if(typeof raw!=="string"||raw.length>4096)return null;
 try{const url=new URL(raw);if(url.protocol!=="https:"||url.username||url.password)return null;url.hash="";return url.href;}catch{return null;}
}
export function atlasConnectionFocus(value:{id:unknown;url:unknown;observedAt:unknown;clock:unknown}):AtlasConnectionFocus|null{
 const url=canonical(value.url);
 if(!url||typeof value.id!=="string"||!value.id||value.id.length>512||
 typeof value.observedAt!=="number"||!Number.isSafeInteger(value.observedAt)||value.observedAt<=0||
 (value.clock!=="PUBLISHER_PUBLISHED"&&value.clock!=="INDEX_FIRST_SEEN"))return null;
 return {id:value.id,url,observedAt:value.observedAt,clock:value.clock};
}
/** All identity fields must still match the graph's own independently admitted source. */
export function matchesAtlasConnection(focus:AtlasConnectionFocus,source:{id:unknown;url:unknown;observedAt:unknown;clock:unknown}):boolean{
 const expected=atlasConnectionFocus(focus),actual=atlasConnectionFocus(source);
 return !!expected&&!!actual&&expected.id===actual.id&&expected.url===actual.url&&expected.observedAt===actual.observedAt&&expected.clock===actual.clock;
}
