// Explicit, bounded public read. No provider-direct traffic, user token, cookies or mutations.
import {investReleaseTargets,investResponseAdmitted,investReleaseEvidence} from './invest-release-contract.mjs';
const targets=investReleaseTargets(process.env.VITE_MOBILE_OFFICIAL_ORIGIN_READY==='true'),outcomes=[];
for(const {origin,symbol,path} of targets){
 let state='NETWORK_UNAVAILABLE',status=null;
 try{
  const response=await fetch('https://vetointelligence.com'+path,{method:'GET',headers:{Origin:origin,Accept:'application/json'},cache:'no-store',credentials:'omit',redirect:'manual',signal:AbortSignal.timeout(12000)});
  status=response.status;
  if(!investResponseAdmitted(response,origin)){state='HTTP_OR_CORS_NOT_ACCEPTED';await response.body?.cancel();}
  else state=investReleaseEvidence(await response.text(),symbol,Date.now())?'PASS':'EVIDENCE_NOT_ACCEPTED';
 }catch{state='NETWORK_OR_DECODE_UNAVAILABLE'}
 outcomes.push(state);
 console.log('MOBILE_INVEST_RELEASE_PROBE',JSON.stringify({origin,symbol,status,state}));
}
const ready=targets.length>0&&outcomes.every(s=>s==='PASS');
console.log('MOBILE_INVEST_RELEASE_GATE',JSON.stringify({state:ready?'PASS':'HOLD',passed:outcomes.filter(s=>s==='PASS').length,total:targets.length,physicalAcceptance:'NOT_TESTED'}));
if(!ready)process.exitCode=1;
