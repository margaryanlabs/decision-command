// Settle local waiting even if an injected transport ignores AbortSignal.
// Cancellation does not imply that a remote write was rolled back.
export async function settleOnAbort(signal,run){
 if(!signal)return await run();
 if(signal.aborted)return {state:'cancelled'};
 let stop;
 const cancelled=new Promise(resolve=>{stop=()=>resolve({state:'cancelled'});signal.addEventListener('abort',stop,{once:true})});
 try{
  const result=await Promise.race([cancelled,run()]);
  return signal.aborted?{state:'cancelled'}:result;
 }finally{signal.removeEventListener('abort',stop)}
}
