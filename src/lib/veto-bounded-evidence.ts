const MAX_EVIDENCE_BYTES=128*1024;
async function readBoundedEvidence(response:Response,maxRows:number):Promise<unknown[]> {
  const length=response.headers.get("content-length");
  const type=response.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
  if(!response.ok||type!=="application/json"||!response.body||
      (length!==null&&(!/^\d+$/.test(length)||Number(length)>MAX_EVIDENCE_BYTES))){
    await response.body?.cancel().catch(()=>undefined);
    return [];
  }
  const reader=response.body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});
  let bytes=0,raw="";
  try{
    for(;;){
      const {done,value}=await reader.read();
      if(done)break;
      bytes+=value.length;
      if(bytes>MAX_EVIDENCE_BYTES)throw Error("EVIDENCE_RESPONSE_TOO_LARGE");
      raw+=decoder.decode(value,{stream:true});
    }
    raw+=decoder.decode();
    const parsed:unknown=JSON.parse(raw);
    return Array.isArray(parsed)&&parsed.length<=maxRows?parsed:[];
  }catch{
    await reader.cancel().catch(()=>undefined);
    return [];
  }finally{reader.releaseLock();}
}
export {readBoundedEvidence};
