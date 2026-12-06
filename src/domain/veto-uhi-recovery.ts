/** Read-only saved response. No execution, wallet mutation or financial evidence. */
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
export function recoveryRequest(input:unknown){
 if(!record(input)||Object.keys(input).length!==2||!uuid(input["conversation_id"])||!uuid(input["request_id"]))return null;
 return {conversation_id:input["conversation_id"].toLowerCase(),request_id:input["request_id"].toLowerCase()};
}
export function recoveryView(input:unknown){
 if(input===null)return {version:'uhi-recovery-v1',state:'NOT_AVAILABLE',executionAuthority:false} as const;
 if(!record(input)||Object.keys(input).length!==2||(input["locale"]!=='ru'&&input["locale"]!=='en')||typeof input["answer"]!=='string'||!input["answer"].trim()||Array.from(input["answer"]).length>100000||input["answer"].includes('\u0000')||new TextEncoder().encode(input["answer"]).length>400000)return null;
 return {version:'uhi-recovery-v1',state:'RECOVERED',locale:input["locale"],answer:input["answer"],source:'EXTERNAL_GENERAL',financialEvidence:false,executionAuthority:false} as const;
}
type Dependencies={verify:()=>Promise<{id:string}|null>;read:(actor:string,conversation:string,request:string)=>Promise<unknown>};
export async function recoverForOwner(enabled:boolean,actor:string,input:unknown,deps:Dependencies){
 const fail=(code:string,status:number)=>({status,body:{code}});
 if(enabled!==true)return fail('UNAVAILABLE',404);
 const req=recoveryRequest(input);
 if(!req)return fail('INVALID_REQUEST',400);
 try{
  const owner=await deps.verify();
  if(!uuid(actor)||!owner||!uuid(owner.id)||owner.id.toLowerCase()!==actor.toLowerCase())return fail('AUTH_REQUIRED',401);
  const result=recoveryView(await deps.read(owner.id.toLowerCase(),req.conversation_id,req.request_id));
  return result?{status:200,body:result}:fail('RECOVERY_UNAVAILABLE',503);
 }catch{return fail('RECOVERY_UNAVAILABLE',503);}
}
