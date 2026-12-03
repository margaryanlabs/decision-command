import {postMobileAi} from './ai-transport.mjs';
import {readDecisionMemory} from './pcc-memory.mjs';
import {activityArgs,decodeActivity} from './activity.mjs';
import {decodeMembership} from './commercial.mjs';
export {decodeMembership} from './commercial.mjs';
export const AUTH_ORIGIN='https://zomtqhwbkzvgbaxfzxvs.supabase.co';
export const API_ORIGIN='https://vetointelligence.com';
export function identityConfig(enabled,url,key,api){
 if(enabled!=='true'||url!==AUTH_ORIGIN||api!==API_ORIGIN||typeof key!=='string'||!/^sb_publishable_[A-Za-z0-9_-]{12,}$/.test(key))return null;
 return {url,key,api};
}
export function decodeAiAccess(status,data){
 if(status===401)return 'signed-out';
 if(status===403)return 'restricted';
 return status===200&&data?.code==='AUTHORIZED'&&['operator','dialogue'].includes(data.scope)?'authorized':'unavailable';
}
export async function readIdentityAccess(token,fetcher=fetch){
 if(typeof token!=='string'||!token.trim())return {membership:{state:'signed-out'},ai:'signed-out'};
 async function read(path){try{const r=await fetcher(API_ORIGIN+path,{method:'GET',headers:{Authorization:'Bearer '+token,Accept:'application/json'},cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(10000)});return [r.status,r.status===200?await r.json():null]}catch{return [0,null]}}
 const [m,a]=await Promise.all([read('/api/vc-billing/membership'),read('/api/veto-synapse?access=1')]);
 const membership=decodeMembership(...m),ai=decodeAiAccess(...a);
 return membership.state==='signed-out'||ai==='signed-out'?{membership:{state:'signed-out'},ai:'signed-out'}:{membership,ai};
}
// Never write tokens or OTPs to persistent storage. Server grants access separately.
export function createIdentityController(auth,fetcher=fetch,inboxReader=null){
 let revision=0,session=null,aiAccess='signed-out';
 const pending=new Set();
 function clear(){session=null;aiAccess='signed-out';for(const c of pending)c.abort();pending.clear()}
 const signedOut=()=>({state:'signed-out',membership:{state:'signed-out'},ai:'signed-out'});
 return {
 async requestCode(email){if(typeof email!=='string'||email.length>254||!/^\S+@\S+\.\S+$/.test(email))return false;try{const {error}=await auth.signInWithOtp({email:email.trim(),options:{shouldCreateUser:false}});return !error}catch{return false}},
 async verify(email,code){const id=++revision;clear();if(typeof code!=='string'||!/^\d{6,8}$/.test(code))return {state:'invalid-code'};
 try{const {data,error}=await auth.verifyOtp({email,token:code,type:'email'});if(id!==revision)return {state:'superseded'};if(error||!data?.session?.access_token)return {state:'invalid-code'};
 const candidate=data.session;if(!Number.isFinite(candidate.expires_at)||candidate.expires_at*1000<=Date.now())return {state:'unavailable'};const verified=await auth.getUser(candidate.access_token);if(id!==revision)return {state:'superseded'};
 if(verified.error||!verified.data?.user?.id||verified.data.user.id!==candidate.user?.id)return {state:'unavailable'};
 const access=await readIdentityAccess(candidate.access_token,fetcher);if(id!==revision)return {state:'superseded'};
 if(access.ai==='signed-out'||candidate.expires_at*1000<=Date.now())return signedOut();session=candidate;aiAccess=access.ai;return {state:'verified',...access};
 }catch{return id===revision?{state:'unavailable'}:{state:'superseded'}}},
 async refreshAccess(){
  if(!session||session.expires_at*1000<=Date.now())return signedOut();
  if(pending.size)return {state:'busy'};
  const id=revision,candidate=session,controller=new AbortController();pending.add(controller);
  try{
   const access=await readIdentityAccess(candidate.access_token,fetcher);
   if(id!==revision||session!==candidate||controller.signal.aborted)return {state:'superseded'};
   if(access.ai==='signed-out'||candidate.expires_at*1000<=Date.now()){++revision;clear();return signedOut()}
   aiAccess=access.ai;return {state:'verified',...access};
  }finally{pending.delete(controller)}
 },
 async signOut(){++revision;clear();try{const {error}=await auth.signOut({scope:'local'});return {...signedOut(),revoked:!error}}catch{return {...signedOut(),revoked:false}}},
 async aiRequest(action,payload,signal){
  if(!session||!Number.isFinite(session.expires_at)||session.expires_at*1000<=Date.now())return {state:'signed-out'};
  if(aiAccess!=='authorized')return {state:'restricted'};
  if(pending.size)return {state:'busy'};
  const id=revision,controller=new AbortController();pending.add(controller);
  const stop=()=>controller.abort();
  if(signal?.aborted){pending.delete(controller);return {state:'cancelled'}}
  signal?.addEventListener('abort',stop,{once:true});
  const timer=setTimeout(()=>controller.abort(),70000);
  try{const result=await postMobileAi(fetcher,session.access_token,action,payload,controller.signal);if(id!==revision)return {state:'superseded'};if(signal?.aborted)return {state:'cancelled'};if(controller.signal.aborted)return {state:'unavailable'};
   if(!session||session.expires_at*1000<=Date.now()){++revision;clear();return {state:'signed-out'}}
   if(result.state==='signed-out'){++revision;clear()}else if(result.state==='restricted')aiAccess='restricted';return result;
  }finally{signal?.removeEventListener('abort',stop);clearTimeout(timer);pending.delete(controller)}
 },
 async memoryRequest(signal){
  if(!session||!Number.isFinite(session.expires_at)||session.expires_at*1000<=Date.now())return {state:'signed-out'};
  if(signal?.aborted)return {state:'cancelled'};
  if(pending.size)return {state:'busy'};
  const id=revision,controller=new AbortController();pending.add(controller);
  const stop=()=>controller.abort();
  signal?.addEventListener('abort',stop,{once:true});
  const timer=setTimeout(()=>controller.abort(),15000);
  try{const result=await readDecisionMemory(fetcher,session.access_token,controller.signal);if(id!==revision)return {state:'superseded'};
   if(!session||session.expires_at*1000<=Date.now()){++revision;clear();return {state:'signed-out'}}
   if(result.state==='signed-out'){++revision;clear();return result}
   if(signal?.aborted)return {state:'cancelled'};
   if(controller.signal.aborted)return {state:'unavailable'};
   return result;
  }finally{signal?.removeEventListener('abort',stop);clearTimeout(timer);pending.delete(controller)}
 },
 async activityRequest(unread=false,cursor=null){
  const args=activityArgs(unread,cursor);
  if(!args||!inboxReader)return {state:'unavailable'};
  if(!session||!Number.isFinite(session.expires_at)||session.expires_at*1000<=Date.now())return {state:'signed-out'};
  if(pending.size)return {state:'busy'};
  const id=revision,controller=new AbortController(),candidate=session;pending.add(controller);
  const timer=setTimeout(()=>controller.abort(),15000);
  const current=()=>id===revision&&!controller.signal.aborted&&session===candidate&&candidate.expires_at*1000>Date.now();
  try{
   const before=await auth.getUser(candidate.access_token);
   if(!current())return {state:'superseded'};
   if(before.error||before.data?.user?.id!==candidate.user.id)return {state:'unavailable'};
   const result=await inboxReader(args,controller.signal,candidate);
   if(!current())return {state:'superseded'};
   const after=await auth.getUser(candidate.access_token);
   if(!current())return {state:'superseded'};
   if(after.error||after.data?.user?.id!==candidate.user.id||result.error)return {state:'unavailable'};
   const page=decodeActivity(result.data);
   return page?{state:'received',page}:{state:'unavailable'};
  }catch{return {state:'unavailable'}}
  finally{clearTimeout(timer);pending.delete(controller)}
 },
 hasSession(now=Date.now()){if(session&&(!Number.isFinite(session.expires_at)||session.expires_at*1000<=now)){++revision;clear()}return Boolean(session)}
 };
}
