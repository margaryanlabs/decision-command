import {createFileRoute} from "@tanstack/react-router";

/**
 * Official NASA SVS Earth textures for the existing VETO globe.
 * Same-origin delivery avoids tainted WebGL/canvas reads on Render SSR.
 * Strictly two fixed public NASA assets; no arbitrary proxy URL or secrets.
 * Historical imagery, NOT live satellite observation.
 */
const NASA_SVS_TEXTURES={
  "blue-marble.png":"https://svs.gsfc.nasa.gov/vis/a000000/a002900/a002915/bluemarble-2048.png",
  "city-lights.png":"https://svs.gsfc.nasa.gov/vis/a000000/a002900/a002916/earthatnight-2048.png"
} as const;
type TextureName=keyof typeof NASA_SVS_TEXTURES;
const isAllowed=(v:string):v is TextureName=>
  Object.prototype.hasOwnProperty.call(NASA_SVS_TEXTURES,v);
const PNG_SIGNATURE=[137,80,78,71,13,10,26,10] as const;
const PNG_WIDTH=2048,PNG_HEIGHT=1024;
const MAX_BYTES=3_000_000;
const TTL=7*86400000;
const cache=new Map<TextureName,{until:number;bytes:Uint8Array<ArrayBuffer>}>();
const pending=new Map<TextureName,Promise<Uint8Array<ArrayBuffer>|null>>();
const NOT_FOUND_HEADERS={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"} as const;
const IMAGE_HEADERS={
  "Content-Type":"image/png",
  "X-Content-Type-Options":"nosniff",
  "Cross-Origin-Resource-Policy":"same-origin",
  "Cache-Control":"public, max-age=86400, stale-while-revalidate=604800"
} as const;

function isExpectedImage(bytes:Uint8Array):boolean{
  if(bytes.length<100_000||bytes.length>MAX_BYTES)return false;
  for(let i=0;i<PNG_SIGNATURE.length;i++)
    if(bytes[i]!==PNG_SIGNATURE[i])return false;
  const data=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  return data.getUint32(16,false)===PNG_WIDTH&&data.getUint32(20,false)===PNG_HEIGHT;
}
async function fromBuiltPublicAsset(name:TextureName):Promise<Uint8Array<ArrayBuffer>|null>{
  try {
    // The Vite build copies the two verified NASA PNGs into .output/public.
    // Prefer immutable local files over outbound NASA access at request time.
    const {readFile}=await import("node:fs/promises");
    const {join}=await import("node:path");
    const path=join(process.cwd(),".output","public","earth",name);
    const file=await readFile(path);
    const bytes=new Uint8Array(file.length);
    bytes.set(file);
    return isExpectedImage(bytes)?bytes:null;
  }catch{return null;}
}
async function fetchNASA(name:TextureName):Promise<Uint8Array<ArrayBuffer>|null>{
  try{
    const response=await fetch(NASA_SVS_TEXTURES[name],{
      cache:"no-store",signal:AbortSignal.timeout(12000),
      headers:{"Accept":"image/png","User-Agent":"VETO-EYE/1.0 NASA SVS public texture"}
    });
    if(!response.ok)return null;
    const size=Number(response.headers.get("content-length")??"0");
    if(Number.isFinite(size)&&size>MAX_BYTES)return null;
    const bytes=new Uint8Array(await response.arrayBuffer());
    if(!isExpectedImage(bytes))return null;
    cache.set(name,{bytes,until:Date.now()+TTL});
    return bytes;
  }catch{return null;}
}
async function textureResponse(name:TextureName):Promise<Response>{
  const cached=cache.get(name);
  if(cached&&cached.until>Date.now())
    return new Response(cached.bytes.slice(),{headers:IMAGE_HEADERS});
  let task=pending.get(name);
  if(!task){
    task=(async()=>{
      const local=await fromBuiltPublicAsset(name);
      if(local){
        cache.set(name,{bytes:local,until:Date.now()+TTL});
        return local;
      }
      return fetchNASA(name);
    })().finally(()=>pending.delete(name));
    pending.set(name,task);
  }
  const bytes=await task;
  if(!bytes)return Response.json({error:"NASA_TEXTURE_UNAVAILABLE"},{
    status:503,headers:NOT_FOUND_HEADERS});
  return new Response(bytes.slice(),{headers:IMAGE_HEADERS});
}
export const Route=createFileRoute("/earth/$filename")({
  server:{handlers:{GET:async({params})=>{
    const filename=params.filename;
    if(!isAllowed(filename))
      return Response.json({error:"UNKNOWN_EARTH_TEXTURE"},{
        status:404,headers:NOT_FOUND_HEADERS});
    return textureResponse(filename);
  }}}
});
