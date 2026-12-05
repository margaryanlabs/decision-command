// Receipt-only feature scope. Never enable a product without an explicit true.
const flags=Object.freeze({ai:'VITE_MOBILE_AI_ENABLED',eye:'VITE_MOBILE_EYE_ENABLED',invest:'VITE_MOBILE_INVEST_FILINGS_ENABLED',official:'VITE_MOBILE_OFFICIAL_ORIGIN_READY'});
export function releaseFeatureProfile(env={}){
 const requested={};
 for(const [feature,key] of Object.entries(flags)){
  const value=env[key];
  if(value!==undefined&&value!=='true'&&value!=='false')throw Error('INVALID_RELEASE_FEATURE_FLAG: '+key);
  requested[feature]=value==='true';
 }
 return {requested,scope:requested.ai&&requested.eye&&requested.invest?'FULL_FEATURE_CANDIDATE':'LIMITED_FEATURE_CANDIDATE',privateApiOrigin:'PREVIEW_ONLY',commercial:'HOLD'};
}
export function releaseFeatureEnvironment(env,profile){
 // Explicit process values take precedence over Vite's ignored .env files.
 // Use the same settings for build and probes. No secret values in the receipt.
 const next={...env};
 for(const [feature,key] of Object.entries(flags))next[key]=profile.requested[feature]===true?'true':'false';
 return next;
}
