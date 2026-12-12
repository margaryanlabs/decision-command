const MAX_BODY_BYTES=8192;
type BodyResult={ok:true;value:Record<string,unknown>}|{ok:false;status:number;error:string};
export async function readTelegramBody(req:Request):Promise<BodyResult>{
  const fail=(status:number,error:string):BodyResult=>({ok:false,status,error});
  const length=req.headers.get("content-length");
  if(length!==null&&(!/^\d+$/.test(length)||!Number.isSafeInteger(Number(length)))){
    await req.body?.cancel().catch(()=>undefined);return fail(400,"INVALID_BODY");
  }
  if(length!==null&&Number(length)>MAX_BODY_BYTES){
    await req.body?.cancel().catch(()=>undefined);return fail(413,"BODY_TOO_LARGE");
  }
  if(req.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase()!=="application/json"||!req.body){
    await req.body?.cancel().catch(()=>undefined);return fail(400,"INVALID_JSON");
  }
  const reader=req.body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});
  let size=0,raw="";
  try{
    for(;;){
      const {done,value}=await reader.read();if(done)break;
      size+=value.length;
      if(size>MAX_BODY_BYTES){await reader.cancel().catch(()=>undefined);return fail(413,"BODY_TOO_LARGE");}
      raw+=decoder.decode(value,{stream:true});
    }
    raw+=decoder.decode();
    const data:unknown=JSON.parse(raw);
    if(!data||typeof data!=="object"||Array.isArray(data))return fail(400,"INVALID_BODY");
    return {ok:true,value:data as Record<string,unknown>};
  }catch{await reader.cancel().catch(()=>undefined);return fail(400,"INVALID_JSON");}
  finally{reader.releaseLock();}
}
export function validTelegramSession(expires:unknown,now=Date.now()):boolean{
  if(typeof expires!=="string"||!Number.isFinite(now))return false;
  const deadline=Date.parse(expires);
  return Number.isFinite(deadline)&&deadline>now;
}
