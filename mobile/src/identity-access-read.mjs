// Abortable, read-only access check; no session storage or entitlement decisions.
// Never retain provider text, identifiers or unknown error fields.
export async function mobileDenialCode(response){
 try{const body=await response.json();return ['OPERATOR_REQUIRED','MOBILE_ORIGIN_RESTRICTED'].includes(body?.code)?body.code:null}catch{return null}
}
export async function readAccessPair(fetcher,origin,token,signal){
 const denied=()=>[[0,null],[0,null]];
 if(typeof token!=='string'||!token.trim()||signal?.aborted)return denied();
 async function read(path){
  const controller=new AbortController();
  const requestSignal=signal?AbortSignal.any([signal,controller.signal]):controller.signal;
  if(requestSignal.aborted)return [0,null];
  let stop;
  const aborted=new Promise(resolve=>{stop=()=>resolve([0,null]);requestSignal.addEventListener('abort',stop,{once:true})});
  const timer=setTimeout(()=>controller.abort(),10000);
  try{
   return await Promise.race([aborted,(async()=>{
    const r=await fetcher(origin+path,{method:'GET',headers:{Authorization:'Bearer '+token,Accept:'application/json'},cache:'no-store',credentials:'omit',redirect:'error',signal:requestSignal});
    if(requestSignal.aborted)return [0,null];
    let data=null;
    if(r.status===200)data=await r.json();
    else if(path==='/api/veto-synapse?access=1'&&r.status===403){
     // Only known machine codes survive. Never render provider or gateway text.
     const code=await mobileDenialCode(r);if(code)data={code};
    }
    return requestSignal.aborted?[0,null]:[r.status,data];
   })()]);
  }catch{return [0,null]}
  finally{clearTimeout(timer);requestSignal.removeEventListener('abort',stop)}
 }
 const results=await Promise.all([read('/api/vc-billing/membership'),read('/api/veto-synapse?access=1')]);
 return signal?.aborted?denied():results;
}
