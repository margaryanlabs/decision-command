// Read-only diagnostic. No user token, OTP, POST or mutation is sent.
import {origin,acceptsPreflight,deniesAnonymous,deniesForeignOrigin,deniesOutOfScope} from './api-preflight-contract.mjs';
const api='https://vetointelligence.com';
const routes=[['/api/veto-synapse?access=1','GET','authorization'],['/api/veto-synapse','POST','authorization,content-type'],['/api/vc-billing/membership','GET','authorization'],['/api/charts-memory','GET','authorization']];
const strict=process.argv.includes('--strict');
const outcomes=[];
async function probe(name,path,options,accept){
 let result='UNAVAILABLE',status=null;
 try{
  const r=await fetch(api+path,{...options,redirect:'manual',cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(10000)});
  status=r.status;result=accept(r)?'PASS':'NOT_ACCEPTED';
  await r.body?.cancel();
 }catch{result='UNAVAILABLE'}
 outcomes.push(result);console.log(name,JSON.stringify({path,status,result}));
}
const options=(method,requested,requestOrigin=origin)=>({method:'OPTIONS',headers:{Origin:requestOrigin,'Access-Control-Request-Method':method,'Access-Control-Request-Headers':requested}});
for(const [path,method,requested] of routes){
 await probe('MOBILE_API_PREFLIGHT',path,options(method,requested),r=>acceptsPreflight(r,method,requested));
 await probe('MOBILE_API_FOREIGN_ORIGIN',path,options(method,requested,'https://mobile-origin-probe.invalid'),deniesForeignOrigin);
}
for(const [path,method] of routes.filter(r=>r[1]==='GET')){
 await probe('MOBILE_API_ANONYMOUS',path,{method,headers:{Origin:origin,Accept:'application/json'}},deniesAnonymous);
}
await probe('MOBILE_API_SCOPE_DENIAL','/api/veto-synapse?access=1&extra=1',options('GET','authorization'),deniesOutOfScope);
await probe('MOBILE_API_SCOPE_DENIAL','/api/charts-memory',options('POST','authorization,content-type'),deniesOutOfScope);
const ready=outcomes.every(x=>x==='PASS');
console.log('MOBILE_API_RELEASE_GATE',JSON.stringify({result:ready?'PASS':'HOLD',passed:outcomes.filter(x=>x==='PASS').length,total:outcomes.length,strict,authenticatedAcceptance:'NOT_TESTED'}));
if(strict&&!ready)process.exitCode=1;
