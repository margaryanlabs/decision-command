/**
 * Strict, bounded JSON object reader for Charts billing and public IPNs.
 * Stream bytes, not decoded UTF-16 characters: Request.text() would allocate
 * the entire attacker-controlled HTTP body before enforcing a size limit.
 *
 * Returns null on invalid UTF-8, malformed lengths, truncated/mismatched
 * content length, oversized streams and non-object JSON. Never logs payloads.
 */
export async function readSmallBody(
 request:Request,maxBytes=2300,
):Promise<Record<string,unknown>|null>{
 if(!Number.isSafeInteger(maxBytes)||maxBytes<1)return null;
 const header=request.headers.get("content-length");
 let declared:number|null=null;
 if(header!==null){
  if(!/^[0-9]+$/.test(header))return null;
  declared=Number(header);
  if(!Number.isSafeInteger(declared)||declared>maxBytes)return null;
 }
 if(!request.body)return null;
 let reader:ReadableStreamDefaultReader<Uint8Array>;
 try{reader=request.body.getReader();}
 catch{return null;}
 const parts:Uint8Array[]=[];
 let total=0;
 const abandon=()=>{void reader.cancel().catch(()=>{});};
 try{
  while(true){
   const {done,value}=await reader.read();
   if(done)break;
   if(!(value instanceof Uint8Array)){abandon();return null;}
   total+=value.byteLength;
   if(total>maxBytes){abandon();return null;}
   parts.push(value);
  }
  if(total===0||(declared!==null&&declared!==total))return null;
  const bytes=new Uint8Array(total);
  let offset=0;
  for(const part of parts){bytes.set(part,offset);offset+=part.byteLength;}
  const text=new TextDecoder("utf-8",{fatal:true}).decode(bytes);
  const json:unknown=JSON.parse(text);
  if(json===null||typeof json!=="object"||Array.isArray(json))return null;
  return json as Record<string,unknown>;
 }catch{
  abandon();
  return null;
 }finally{
  try{reader.releaseLock();}catch{/* Stream already closed or canceled. */}
 }
}
