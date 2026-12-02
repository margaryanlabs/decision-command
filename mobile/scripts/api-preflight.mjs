// Read-only deployment diagnostic. Never send a user token, OTP, or query payload.
const origin='https://veto-mobile-pwa-preview.onrender.com';
const api='https://vetointelligence.com';
const routes=[['/api/veto-synapse?access=1','GET','authorization'],['/api/veto-synapse','POST','authorization,content-type'],['/api/vc-billing/membership','GET','authorization'],['/api/charts-memory','GET','authorization']];
function allows(list,value){return list.split(',').map(x=>x.trim().toLowerCase()).includes(value.toLowerCase())}
for(const [path,method,requested] of routes){
 try{
  const r=await fetch(api+path,{method:'OPTIONS',headers:{Origin:origin,'Access-Control-Request-Method':method,'Access-Control-Request-Headers':requested},redirect:'manual',signal:AbortSignal.timeout(10000)});
  const allowOrigin=r.headers.get('access-control-allow-origin')??'',methods=r.headers.get('access-control-allow-methods')??'',headers=r.headers.get('access-control-allow-headers')??'';
  const ok=r.ok&&(allowOrigin===origin||allowOrigin==='*')&&allows(methods,method)&&requested.split(',').every(h=>allows(headers,h));
  console.log('MOBILE_API_PREFLIGHT',JSON.stringify({path,method,status:r.status,originAllowed:allowOrigin===origin||allowOrigin==='*',methodAllowed:allows(methods,method),headersAllowed:requested.split(',').every(h=>allows(headers,h)),result:ok?'PASS':'NOT_ACCEPTED'}));
  await r.body?.cancel();
 }catch(e){console.log('MOBILE_API_PREFLIGHT',JSON.stringify({path,method,result:'UNAVAILABLE',error:e.name}))}
}
for(const path of ['/api/veto-synapse?access=1','/api/vc-billing/membership']){
 try{const r=await fetch(api+path,{method:'GET',headers:{Origin:origin,Accept:'application/json'},redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(10000)});console.log('MOBILE_API_ANONYMOUS',JSON.stringify({path,status:r.status,cors:r.headers.get('access-control-allow-origin')===origin||r.headers.get('access-control-allow-origin')==='*'}));await r.body?.cancel()}catch(e){console.log('MOBILE_API_ANONYMOUS',JSON.stringify({path,result:'UNAVAILABLE',error:e.name}))}
}
