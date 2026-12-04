// Abortable, read-only access check; no session storage or entitlement decisions.
export async function readAccessPair(fetcher,origin,token,signal){
 const denied=()=>[[0,null],[0,null]];
 if(typeof token!=='string'||!token.trim()||signal?.aborted)return denied();
 async function read(path){
  try{
   const timeout=AbortSignal.timeout(10000);
   const requestSignal=signal?AbortSignal.any([signal,timeout]):timeout;
   if(requestSignal.aborted)return [0,null];
   const r=await fetcher(origin+path,{method:'GET',headers:{Authorization:'Bearer '+token,Accept:'application/json'},cache:'no-store',credentials:'omit',redirect:'error',signal:requestSignal});
   if(requestSignal.aborted)return [0,null];
   const data=r.status===200?await r.json():null;
   return requestSignal.aborted?[0,null]:[r.status,data];
  }catch{return [0,null]}
 }
 const results=await Promise.all([read('/api/vc-billing/membership'),read('/api/veto-synapse?access=1')]);
 return signal?.aborted?denied():results;
}
