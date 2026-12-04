import {readActivity} from './activity-read.mjs';
import {readAccessPair} from './identity-access-read.mjs';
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
export async function readIdentityAccess(token,fetcher=fetch,signal){
 if(typeof token!=='string'||!token.trim())return {membership:{state:'signed-out'},ai:'signed-out'};
 const [m,a]=await readAccessPair(fetcher,API_ORIGIN,token,signal);
 const membership=decodeMembership(...m),ai=decodeAiAccess(...a);
 return membership.state==='signed-out'||ai==='signed-out'?{membership:{state:'signed-out'},ai:'signed-out'}:{membership,ai};
}

// Exact mobile deployment origin; never share tokens across web and mobile origins.
// Only the PKCE verifier survives a same-tab redirect, not access/refresh tokens.
export const MOBILE_AUTH_ORIGIN='https://veto-mobile-pwa-preview.onrender.com';
export const MOBILE_AUTH_STORAGE='veto-mobile-auth-v1';
export const MOBILE_PKCE_KEY=MOBILE_AUTH_STORAGE+'-code-verifier';
export function mobileOAuthRedirect(enabled,origin){return enabled===true&&origin===MOBILE_AUTH_ORIGIN?MOBILE_AUTH_ORIGIN+'/':null}
export function mobileOAuthCode(href,enabled){try{const u=new URL(href);if(!mobileOAuthRedirect(enabled,u.origin)||u.pathname!=='/'||u.hash||u.username||u.password)return null;const values=u.searchParams.getAll('code');return values.length===1&&values[0]&&values[0].length<=2048&&[...u.searchParams.keys()].every(k=>k==='code')?values[0]:null}catch{return null}}
export function mobileOAuthStorage(storage){const memory=new Map();return {getItem:k=>k===MOBILE_PKCE_KEY?storage?.getItem(k)??null:memory.get(k)??null,setItem:(k,v)=>{if(k===MOBILE_PKCE_KEY){if(!storage)throw Error('PKCE_STORAGE_UNAVAILABLE');storage.setItem(k,v)}else memory.set(k,v)},removeItem:k=>{if(k===MOBILE_PKCE_KEY)storage?.removeItem(k);else memory.delete(k)}}}
export function mobileProviderUrl(value,origin){try{const u=new URL(value);return u.origin===origin&&u.pathname==='/auth/v1/authorize'&&!u.username&&!u.password&&u.searchParams.get('provider')==='google'?u.href:null}catch{return null}}

// Never write tokens or OTPs to persistent storage. Server grants access separately.
export function createIdentityController(auth,fetcher=fetch,inboxReader=null,unifiedEnabled=false,registrationEnabled=false){
 let revision=0,session=null,aiAccess='signed-out';
 const pending=new Set();
 function clear(){session=null;aiAccess='signed-out';for(const c of pending)c.abort();pending.clear()}
 const signedOut=()=>({state:'signed-out',membership:{state:'signed-out'},ai:'signed-out'});
 async function admit(id,result){const {data,error}=result;if(id!==revision)return {state:'superseded'};if(error||!data?.session?.access_token)return {state:'invalid-code'};
 const candidate=data.session;if(!Number.isFinite(candidate.expires_at)||candidate.expires_at*1000<=Date.now())return {state:'unavailable'};const verified=await auth.getUser(candidate.access_token);if(id!==revision)return {state:'superseded'};
 if(verified.error||!verified.data?.user?.id||verified.data.user.id!==candidate.user?.id)return {state:'unavailable'};
 const controller=new AbortController();pending.add(controller);let access;
 try{access=await readIdentityAccess(candidate.access_token,fetcher,controller.signal)}finally{pending.delete(controller)}
 if(id!==revision||controller.signal.aborted)return {state:'superseded'};
 if(access.ai==='signed-out'||candidate.expires_at*1000<=Date.now())return signedOut();session=candidate;aiAccess=access.ai;return {state:'verified',...access};
 }
 return {
 async requestCode(email,mode='login'){if(!['login','register'].includes(mode)||mode==='register'&&registrationEnabled!==true)return false;if(typeof email!=='string'||email.length>254||!/^\S+@\S+\.\S+$/.test(email))return false;try{const {error}=await auth.signInWithOtp({email:email.trim(),options:{shouldCreateUser:mode==='register'}});return !error}catch{return false}},
 async verify(email,code){const id=++revision;clear();if(typeof code!=='string'||!/^\d{6,8}$/.test(code))return {state:'invalid-code'};try{return await admit(id,await auth.verifyOtp({email,token:code,type:'email'}))}catch{return id===revision?{state:'unavailable'}:{state:'superseded'}}},
 async exchangeOAuth(code){const id=++revision;clear();if(typeof code!=='string'||!code||code.length>2048)return {state:'invalid-code'};try{return await admit(id,await auth.exchangeCodeForSession(code))}catch{return id===revision?{state:'unavailable'}:{state:'superseded'}}},
 async refreshAccess(){
  if(!session||!Number.isFinite(session.expires_at)||session.expires_at*1000<=Date.now()){if(session){++revision;clear()}return signedOut();}
  if(pending.size)return {state:'busy'};
  const id=revision,candidate=session,controller=new AbortController();pending.add(controller);
  try{
   const access=await readIdentityAccess(candidate.access_token,fetcher,controller.signal);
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
  try{const result=await postMobileAi(fetcher,session.access_token,action,payload,controller.signal,unifiedEnabled===true);if(id!==revision)return {state:'superseded'};if(signal?.aborted)return {state:'cancelled'};if(controller.signal.aborted)return {state:'unavailable'};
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
 async activityRequest(unread=false,cursor=null,signal){
  const args=activityArgs(unread,cursor);
  if(!args||!inboxReader)return {state:'unavailable'};
  if(!session||!Number.isFinite(session.expires_at)||session.expires_at*1000<=Date.now())return {state:'signed-out'};
  if(signal?.aborted)return {state:'cancelled'};
  if(pending.size)return {state:'busy'};
  const id=revision,controller=new AbortController(),candidate=session;pending.add(controller);
  const stop=()=>controller.abort();
  signal?.addEventListener('abort',stop,{once:true});
  const timer=setTimeout(stop,15000);
  const current=()=>id===revision&&session===candidate&&candidate.expires_at*1000>Date.now();
  try{
   const result=await readActivity({auth,inboxReader,decodeActivity,args,candidate,signal:controller.signal,isCurrent:current});
   if(!current())return {state:'superseded'};
   if(signal?.aborted)return {state:'cancelled'};
   if(controller.signal.aborted)return {state:'unavailable'};
   return result;
  }finally{signal?.removeEventListener('abort',stop);clearTimeout(timer);pending.delete(controller)}
 },
 hasSession(now=Date.now()){if(session&&(!Number.isFinite(session.expires_at)||session.expires_at*1000<=now)){++revision;clear()}return Boolean(session)}
 };
}
