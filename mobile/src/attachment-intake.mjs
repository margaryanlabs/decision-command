export const MAX_ATTACHMENT_BYTES=8*1024*1024;
export const attachmentAccept='.png,.jpg,.jpeg,.webp,.pdf';
const types={png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',pdf:'application/pdf'};
const starts=(b,offset,bytes)=>bytes.every((n,i)=>b[offset+i]===n);
export async function inspectAttachment(file){
 if(!file||typeof file.name!=='string'||!file.name||file.name.length>180||/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069/\\]/u.test(file.name))return {state:'invalid-name'};
 const ext=file.name.split('.').pop().toLowerCase(),type=Object.hasOwn(types,ext)?types[ext]:null;
 if(!type||(file.type&&file.type!==type))return {state:'unsupported'};
 if(!Number.isSafeInteger(file.size)||file.size<12||file.size>MAX_ATTACHMENT_BYTES)return {state:'size'};
 try{
  const b=new Uint8Array(await file.slice(0,16).arrayBuffer());
  const match=type==='image/png'?starts(b,0,[137,80,78,71,13,10,26,10]):type==='image/jpeg'?starts(b,0,[255,216,255]):type==='image/webp'?starts(b,0,[82,73,70,70])&&starts(b,8,[87,69,66,80]):starts(b,0,[37,80,68,70,45]);
  return match?{state:'selected',name:file.name,type,size:file.size}:{state:'signature'};
 }catch{return {state:'unavailable'}}
}
