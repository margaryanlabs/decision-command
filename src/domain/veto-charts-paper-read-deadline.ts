/**
 * Bounded, abortable Paper reads. An optional public RPC must not leave an
 * authenticated personal ledger waiting indefinitely on a dead connection.
 *
 * This helper never approves trades, handles entitlements or fabricates data.
 * Callers must still validate the RPC envelope and recheck Charts ownership.
 */
export async function withPaperReadDeadline<T>(
 read:(signal:AbortSignal)=>PromiseLike<T>,
 timeoutMs:number,
):Promise<T>{
 if(!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>30_000)
  throw Error("PAPER_READ_DEADLINE_INVALID");
 const controller=new AbortController();
 let timer:ReturnType<typeof setTimeout>|null=null;
 const deadline=new Promise<never>((_resolve,reject)=>{
  timer=setTimeout(()=>{
   // Resolve the race as a known timeout BEFORE abort can cause the
   // transport to reject with a provider-specific AbortError. This keeps
   // uncertain command outcomes classified consistently.
   reject(Error("PAPER_READ_TIMED_OUT"));
   controller.abort();
  },timeoutMs);
 });
 try{
  // The supplied Supabase PostgREST builder must attach the AbortSignal
  // using .abortSignal(signal) before its thenable is awaited.
  return await Promise.race([Promise.resolve(read(controller.signal)),deadline]);
 }finally{
  if(timer!==null)clearTimeout(timer);
 }
}
