import {createFileRoute} from "@tanstack/react-router";
import {verifySupabaseUser} from "@/lib/supabase-auth.server";
import {
  verifyHistoricalSource017,ProvenanceError,SOURCE_MAX_BODY_BYTES,
} from "@/domain/education/server-source-replay-017";

async function boundedPost(request:Request,max:number):Promise<string>{
  const reader=request.body?.getReader();
  if(!reader)throw new ProvenanceError("BAD_CAPSULE","Missing source capsule");
  let length=0;const chunks:Uint8Array[]=[];
  while(true){
    const {done,value}=await reader.read();
    if(done)break;
    length+=value.byteLength;
    if(length>max){await reader.cancel();throw new ProvenanceError("BAD_CAPSULE","Payload exceeds 700 KB");}
    chunks.push(value);
  }
  const bytes=new Uint8Array(length);
  let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
  return new TextDecoder("utf-8",{fatal:true}).decode(bytes);
}
const HEADERS={
 "Cache-Control":"no-store, max-age=0",
 "X-Content-Type-Options":"nosniff",
};
function failure(code:string,status:number){
 return Response.json({
  ok:false,code,
  note:"No market-source validation was issued. Provider errors never fall back to simulated candles.",
 },{status,headers:HEADERS});
}
export const Route=createFileRoute("/api/frontier-provenance")({
 server:{
  handlers:{
   POST:async({request})=>{
    if(!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))
      return failure("JSON_REQUIRED",415);
    const claimedSize=Number(request.headers.get("content-length"));
    if(Number.isFinite(claimedSize)&&claimedSize>SOURCE_MAX_BODY_BYTES+200)
      return failure("PAYLOAD_TOO_LARGE",413);
    let account;
    try{account=await verifySupabaseUser(request);}
    catch{return failure("AUTH_PROVIDER_UNAVAILABLE",503);}
    if(!account)return failure("ACCOUNT_REQUIRED",401);
    try{
     const body=JSON.parse(await boundedPost(request,SOURCE_MAX_BODY_BYTES+200)) as unknown;
     if(!body||typeof body!=="object"||Array.isArray(body)||
       typeof (body as Record<string,unknown>)['capsule']!=="string")
       return failure("CAPSULE_REQUIRED",422);
     const evidence=await verifyHistoricalSource017((body as {capsule:string}).capsule);
     return Response.json({ok:true,evidence,authority:"READ_ONLY_NO_TRADING"},{
       headers:HEADERS,
     });
    }catch(error){
     if(error instanceof ProvenanceError){
      return failure(error.code,
        error.code==="PROVIDER_UNAVAILABLE"?503:
        error.code==="BAD_CAPSULE"?422:422);
     }
     return failure("MALFORMED_OR_UNAVAILABLE",422);
    }
   },
  },
 },
});
