/** Bounded abortable read, compatible with browsers without AbortSignal.any/timeout. */
export async function withPccReadDeadline<T>(
 read:(signal:AbortSignal)=>PromiseLike<T>,timeoutMs:number,parent?:AbortSignal,
):Promise<T>{
 if(!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>30000)throw Error("PCC_DEADLINE_INVALID");
 if(parent?.aborted)throw Error("PCC_READ_CANCELLED");
 const controller=new AbortController();
 let timer:ReturnType<typeof setTimeout>|undefined;
 let cancel:()=>void=()=>{};
 const deadline=new Promise<never>((_resolve,reject)=>{
  cancel=()=>{reject(Error("PCC_READ_CANCELLED"));controller.abort();};
  parent?.addEventListener("abort",cancel,{once:true});
  timer=setTimeout(()=>{reject(Error("PCC_READ_TIMEOUT"));controller.abort();},timeoutMs);
 });
 try{
  return await Promise.race([Promise.resolve().then(()=>read(controller.signal)),deadline]);
 }finally{
  clearTimeout(timer);parent?.removeEventListener("abort",cancel);
 }
}
