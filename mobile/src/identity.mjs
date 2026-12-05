import {settleOnAbort} from './abortable-request.mjs';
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
 return status===200&&data?.code==='AUTHORIZED'&&data.scope==='dialogue'?'authorized':'unavailable';
}
// Diagnostic only. No membership or error code can grant AI authorization.
export function decodeAiReason(status,data){
 if(decodeAiAccess(status,data)==='authorized')return null;
 if(status===401)return 'sign-in-required';
 if(status===200&&data?.code==='AUTHORIZED'&&data.scope==='operator')return 'unexpected-scope';
 if(status===403&&data?.code==='OPERATOR_REQUIRED')return 'consumer-access-not-granted';
 if(status===403&&data?.code==='MOBILE_ORIGIN_RESTRICTED')return 'origin-restricted';
 if(status===403)return 'access-denied';
 if(status===0)return 'connection-unverified';
 if(status===404)return 'gateway-unavailable';
 return 'service-unavailable';
}
export function aiAccessMessage(reason,ru=false){
 const messages={
 'consumer-access-not-granted':['Your account is verified, but consumer AI access has not been granted. A Charts plan does not confirm AI access.','Аккаунт подтверждён, но доступ к пользовательскому AI ещё не предоставлен. Тариф Charts не подтверждает доступ к AI.'],
 'origin-restricted':['AI access is restricted for this application address.','Доступ к AI ограничен для адреса приложения.'],
 'unexpected-scope':['The server returned a scope that is not valid for Mobile. AI access remains closed.','Сервер вернул недопустимый для Mobile тип доступа. Доступ к AI закрыт.'],
 'access-denied':['The server has not granted AI access.','Сервер не разрешил доступ к AI.'],
 'connection-unverified':['AI access could not be checked. Check your connection and retry.','Не удалось проверить доступ к AI. Проверьте соединение и повторите попытку.'],
 'gateway-unavailable':['The AI service is not available for this request.','AI-сервис недоступен для этого запроса.'],
 'service-unavailable':['AI access could not be verified. Try again later.','Не удалось подтвердить доступ к AI. Повторите попытку позже.']
 };
 return messages[reason]?.[ru?1:0]??null;
}
export async function readIdentityAccess(token,fetcher=fetch,signal){
 if(typeof token!=='string'||!token.trim())return {membership:{state:'signed-out'},ai:'signed-out'};
 const [m,a]=await readAccessPair(fetcher,API_ORIGIN,token,signal);
 const membership=decodeMembership(...m),ai=decodeAiAccess(...a);
 return membership.state==='signed-out'||ai==='signed-out'?{membership:{state:'signed-out'},ai:'signed-out'}:{membership,ai,aiReason:decodeAiReason(...a)};
}

// Exact mobile deployment origin; never share tokens across web and mobile origins.
// Only the PKCE verifier survives a same-tab redirect, not access/refresh tokens.
export const MOBILE_AUTH_ORIGIN='https://veto-mobile-pwa-preview.onrender.com';
export const MOBILE_OFFICIAL_ORIGIN='https://app.vetointelligence.com';
export const MOBILE_AUTH_STORAGE='veto-mobile-auth-v1';
export const MOBILE_PKCE_KEY=MOBILE_AUTH_STORAGE+'-code-verifier';
export function mobileOAuthRedirect(enabled,origin,officialEnabled=false){return enabled===true&&(origin===MOBILE_AUTH_ORIGIN||officialEnabled===true&&origin===MOBILE_OFFICIAL_ORIGIN)?origin+'/':null}
export function mobileOAuthCode(href,enabled,officialEnabled=false){try{const u=new URL(href);if(!mobileOAuthRedirect(enabled,u.origin,officialEnabled)||u.pathname!=='/'||u.hash||u.username||u.password)return null;const values=u.searchParams.getAll('code');return values.length===1&&values[0]&&values[0].length<=2048&&[...u.searchParams.keys()].every(k=>k==='code')?values[0]:null}catch{return null}}
// Provider error messages are untrusted; discard them and show fixed local copy.
export function mobileOAuthCancelled(href,enabled,officialEnabled=false){
 try{const u=new URL(href);if(!mobileOAuthRedirect(enabled,u.origin,officialEnabled)||u.pathname!=='/'||u.username||u.password||u.searchParams.has('code'))return false;
 const query=u.searchParams,hash=new URLSearchParams(u.hash.slice(1));
 if(hash.has('access_token')||hash.has('refresh_token'))return false;
 const allowed=['error','error_code','error_description'];
 const isError=params=>params.has('error')&&[...params.keys()].every(k=>allowed.includes(k));
 return (!u.hash&&isError(query))||(!u.search&&isError(hash));
 }catch{return false}
}
export function mobileOAuthStorage(storage){const memory=new Map();return {getItem:k=>k===MOBILE_PKCE_KEY?storage?.getItem(k)??null:memory.get(k)??null,setItem:(k,v)=>{if(k===MOBILE_PKCE_KEY){if(!storage)throw Error('PKCE_STORAGE_UNAVAILABLE');storage.setItem(k,v)}else memory.set(k,v)},removeItem:k=>{if(k===MOBILE_PKCE_KEY)storage?.removeItem(k);else memory.delete(k)}}}
export function mobileProviderUrl(value,origin){try{const u=new URL(value);return u.origin===origin&&u.pathname==='/auth/v1/authorize'&&!u.username&&!u.password&&u.searchParams.get('provider')==='google'?u.href:null}catch{return null}}

// Never write tokens or OTPs to persistent storage. Server grants access separately.
export function createIdentityController(auth,fetcher=fetch,inboxReader=null,unifiedEnabled=false,registrationEnabled=false){
 let revision=0,session=null,aiAccess='signed-out',nextAutomaticRenewalAt=0,renewing=false;
 const pending=new Set();
 function clear(){session=null;aiAccess='signed-out';renewing=false;for(const c of pending)c.abort();pending.clear()}
 const recoverable=now=>Number.isFinite(now)&&Boolean(session&&session.user?.id&&typeof session.refresh_token==='string'&&session.refresh_token&&typeof auth.refreshSession==='function'&&Number.isFinite(session.expires_at)&&now-session.expires_at*1000<300000);
 const signedOut=()=>({state:'signed-out',membership:{state:'signed-out'},ai:'signed-out'});
 async function admit(id,result){const {data,error}=result;if(id!==revision)return {state:'superseded'};if(error||typeof data?.session?.access_token!=='string'||!data.session.access_token.trim())return {state:'invalid-code'};
 const candidate=data.session;if(typeof candidate.user?.id!=='string'||!candidate.user.id.trim()||!Number.isFinite(candidate.expires_at)||candidate.expires_at*1000<=Date.now())return {state:'unavailable'};
 const controller=new AbortController();pending.add(controller);let access;
 const timer=setTimeout(()=>controller.abort(),10000);
 try{
  const verified=await settleOnAbort(controller.signal,()=>auth.getUser(candidate.access_token));
  clearTimeout(timer);
  if(id!==revision)return {state:'superseded'};
  if(controller.signal.aborted||verified?.error||verified?.data?.user?.id!==candidate.user.id||candidate.expires_at*1000<=Date.now())return {state:'unavailable'};
  access=await readIdentityAccess(candidate.access_token,fetcher,controller.signal);
 }finally{clearTimeout(timer);pending.delete(controller)}
 if(id!==revision||controller.signal.aborted)return {state:'superseded'};
 if(access.ai==='signed-out'||candidate.expires_at*1000<=Date.now())return signedOut();session=candidate;aiAccess=access.ai;return {state:'verified',...access};
 }
 return {
 async requestCode(email,mode='login'){if(!['login','register'].includes(mode)||mode==='register'&&registrationEnabled!==true)return false;if(typeof email!=='string'||email.length>254||!/^\S+@\S+\.\S+$/.test(email))return false;try{const {error}=await auth.signInWithOtp({email:email.trim(),options:{shouldCreateUser:mode==='register'}});return !error}catch{return false}},
 async verify(email,code){const id=++revision;clear();nextAutomaticRenewalAt=0;if(typeof code!=='string'||!/^\d{6,8}$/.test(code))return {state:'invalid-code'};try{return await admit(id,await auth.verifyOtp({email,token:code,type:'email'}))}catch{return id===revision?{state:'unavailable'}:{state:'superseded'}}},
 async exchangeOAuth(code){const id=++revision;clear();nextAutomaticRenewalAt=0;if(typeof code!=='string'||!code||code.length>2048)return {state:'invalid-code'};try{return await admit(id,await auth.exchangeCodeForSession(code))}catch{return id===revision?{state:'unavailable'}:{state:'superseded'}}},
 // Only an already admitted in-memory session is eligible; expired access is never usable.
 renewalDue(now=Date.now()){
  return recoverable(now)&&now>=nextAutomaticRenewalAt&&pending.size===0&&session.expires_at*1000-now<=90000;
 },
 isRenewing(){return renewing},
 discardExpiredSession(now=Date.now()){if(session&&(!Number.isFinite(session.expires_at)||session.expires_at*1000<=now)){++revision;clear()}},
 async renewSession(){
  if(pending.size)return {state:'busy'};
  if(!session||!Number.isFinite(session.expires_at)||session.expires_at*1000<=Date.now()&&!recoverable(Date.now())){if(session){++revision;clear()}return signedOut()}
  const owner=session.user?.id,refreshToken=session.refresh_token;
  if(typeof owner!=='string'||!owner||typeof refreshToken!=='string'||!refreshToken||typeof auth.refreshSession!=='function')return {state:'unavailable'};
  // Avoid a tight refresh loop even if a provider returns a very short-lived token.
  nextAutomaticRenewalAt=Date.now()+30000;
  const id=++revision;clear();renewing=true;
  const controller=new AbortController();pending.add(controller);
  try{
   const result=await auth.refreshSession({refresh_token:refreshToken});
   if(id!==revision||controller.signal.aborted)return {state:'superseded'};
   if(result.error||result.data?.session?.user?.id!==owner)return signedOut();
   const access=await admit(id,result);
   if(id!==revision)return {state:'superseded'};
   return access.state==='verified'?access:signedOut();
  }catch{return id===revision?signedOut():{state:'superseded'}}
  finally{pending.delete(controller);if(id===revision)renewing=false}
 },
 async refreshAccess(){
  if(renewing||pending.size)return {state:'busy'};
  if(!session||!Number.isFinite(session.expires_at)||session.expires_at*1000<=Date.now()){if(session){++revision;clear()}return signedOut();}
  const id=revision,candidate=session,controller=new AbortController();pending.add(controller);
  try{
   const access=await readIdentityAccess(candidate.access_token,fetcher,controller.signal);
   if(id!==revision||session!==candidate||controller.signal.aborted)return {state:'superseded'};
   if(access.ai==='signed-out'||candidate.expires_at*1000<=Date.now()){++revision;clear();return signedOut()}
   aiAccess=access.ai;return {state:'verified',...access};
  }finally{pending.delete(controller)}
 },
 async signOut(){const id=++revision;clear();nextAutomaticRenewalAt=0;try{const {error}=await auth.signOut({scope:'local'});return id===revision?{...signedOut(),revoked:!error}:{state:'superseded'}}catch{return id===revision?{...signedOut(),revoked:false}:{state:'superseded'}}},
 async aiRequest(action,payload,signal){
  if(renewing)return {state:'busy'};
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
  if(renewing)return {state:'busy'};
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
  if(renewing)return {state:'busy'};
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
 hasSession(now=Date.now()){if(!session)return false;if(!Number.isFinite(session.expires_at)||session.expires_at*1000<=now){if(!recoverable(now)){++revision;clear()}return false}return true}
 };
}
