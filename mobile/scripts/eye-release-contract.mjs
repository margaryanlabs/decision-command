export const eyeProbes=Object.freeze([
 Object.freeze({id:'historical',path:'/api/eye-historical-analogs?symbol=BTC'}),
 Object.freeze({id:'relationship',path:'/api/eye-cross-market-relationship?base=BTC&peer=ETH'})
]);
export function eyeResponseAdmitted(response,origin){
 if(response?.status!==200||!response.headers||typeof origin!=='string'||!origin)return false;
 const h=response.headers,a=h.get('access-control-allow-origin');
 return (a==='*'||a===origin)&&!h.has('set-cookie')&&h.get('access-control-allow-credentials')!=='true'&&/^application\/json(?:\s*;|$)/i.test(h.get('content-type')??'');
}
export function eyeReleaseEvidence(id,raw,now,verifyHistorical,verifyRelationship){
 try{
  if(id==='historical')return verifyHistorical(raw,'BTC',now)?.status==='OBSERVED';
  if(id==='relationship')return verifyRelationship(raw,'BTC','ETH',now)?.status==='OBSERVED';
  return false;
 }catch{return false}
}
