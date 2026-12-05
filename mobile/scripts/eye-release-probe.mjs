// Explicit public source diagnostics only. No tokens, mutations or repeated polling.
import {origin} from './api-preflight-contract.mjs';
import {eyeProbes,eyeResponseAdmitted,eyeReleaseEvidence} from './eye-release-contract.mjs';
import {verifyEyeHistoricalAnalogs} from '../src/shared/eye-historical-analogs.ts';
import {verifyEyeCrossMarketRelationship} from '../src/shared/eye-cross-market-relationship.ts';
const outcomes=[];
for(const {id,path} of eyeProbes){
 let state='NETWORK_UNAVAILABLE',status=null;
 try{
  const response=await fetch('https://vetointelligence.com'+path,{method:'GET',headers:{Origin:origin,Accept:'application/json'},cache:'no-store',credentials:'omit',redirect:'manual',signal:AbortSignal.timeout(12000)});
  status=response.status;
  if(!eyeResponseAdmitted(response,origin)){state='HTTP_OR_CORS_NOT_ACCEPTED';await response.body?.cancel();}
  else {
   const body=await response.text();
   state=body.length<=100000&&eyeReleaseEvidence(id,JSON.parse(body),Date.now(),verifyEyeHistoricalAnalogs,verifyEyeCrossMarketRelationship)?'PASS':'EVIDENCE_NOT_ACCEPTED';
  }
 }catch{state='NETWORK_OR_DECODE_UNAVAILABLE'}
 outcomes.push(state);
 console.log('MOBILE_EYE_RELEASE_PROBE',JSON.stringify({id,path,status,state}));
}
const ready=outcomes.every(x=>x==='PASS');
console.log('MOBILE_EYE_RELEASE_GATE',JSON.stringify({state:ready?'PASS':'HOLD',passed:outcomes.filter(x=>x==='PASS').length,total:eyeProbes.length,scope:'PUBLIC_PREVIEW_ORIGIN_ONLY',physicalAcceptance:'NOT_TESTED'}));
if(!ready)process.exitCode=1;
