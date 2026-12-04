// Read-only diagnostic. No user token, OTP, POST or mutation is sent.
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {origin,acceptsPreflight,deniesAnonymous,deniesForeignOrigin,deniesOutOfScope,preflightDiagnostic} from './api-preflight-contract.mjs';
const canonical='https://vetointelligence.com';
const renderOrigin='https://veto-charts-live.onrender.com';
const compareRender=process.argv.includes('--compare-render');
const routes=[['/api/veto-synapse?access=1','GET','authorization'],['/api/veto-synapse','POST','authorization,content-type'],['/api/vc-billing/membership','GET','authorization'],['/api/charts-memory','GET','authorization']];
const strict=process.argv.includes('--strict');
async function runGate(api,target){
const outcomes=[];
async function probe(name,path,options,accept){
 let result='UNAVAILABLE',status=null,diagnostic='NETWORK_UNAVAILABLE';
 try{
  const r=await fetch(api+path,{...options,redirect:'manual',cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(10000)});
  status=r.status;result=accept(r)?'PASS':'NOT_ACCEPTED';diagnostic=preflightDiagnostic(r);
  await r.body?.cancel();
 }catch{result='UNAVAILABLE'}
 outcomes.push(result);console.log(name,JSON.stringify({target,path,status,result,diagnostic}));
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
console.log(target==='canonical'?'MOBILE_API_RELEASE_GATE':'MOBILE_API_RENDER_DIAGNOSTIC',JSON.stringify({target,result:ready?'PASS':'HOLD',passed:outcomes.filter(x=>x==='PASS').length,total:outcomes.length,strict,authenticatedAcceptance:'NOT_TESTED'}));
return ready;
}
const ready=await runGate(canonical,'canonical');
// Optional origin comparison is read-only and cannot replace canonical release acceptance.
const renderReady=compareRender?await runGate(renderOrigin,'render'):true;
if(strict&&(!ready||!renderReady))process.exitCode=1;

// Public EYE must pass its own source and CORS check when explicitly enabled for release.
if(strict&&process.env.VITE_MOBILE_EYE_ENABLED==='true'){
 const eye=spawnSync(process.execPath,['--experimental-strip-types',fileURLToPath(new URL('./eye-release-probe.mjs',import.meta.url))],{stdio:'inherit',timeout:35000});
 if(eye.status!==0||eye.error)process.exitCode=1;
}

// New Invest candidate is default-off. If explicitly enabled in the release environment,
// require the same actual public response decoder and cross-origin admission for every seed issuer.
if(strict&&process.env.VITE_MOBILE_INVEST_FILINGS_ENABLED==='true'){
 const invest=spawnSync(process.execPath,[fileURLToPath(new URL('./invest-release-probe.mjs',import.meta.url))],{stdio:'inherit',timeout:85000});
 if(invest.status!==0||invest.error)process.exitCode=1;
}
