// Release gate for existing public Invest data only, no user data or trading authority.
import {SEC_MOBILE_ISSUERS,decodeInvestFilings} from '../src/invest-filings-mobile.mjs';
export function investReleaseTargets(officialReady=false){
 if(typeof officialReady!=='boolean')return [];
 const origins=['https://veto-mobile-pwa-preview.onrender.com'];
 if(officialReady)origins.push('https://app.vetointelligence.com');
 return origins.flatMap(origin=>Object.keys(SEC_MOBILE_ISSUERS).map(symbol=>({origin,symbol,path:'/api/charts-invest-filings?symbol='+symbol})));
}
export function investResponseAdmitted(response,origin){
 if(response?.status!==200||!response.headers||!['https://veto-mobile-pwa-preview.onrender.com','https://app.vetointelligence.com'].includes(origin))return false;
 const h=response.headers,allow=h.get('access-control-allow-origin');
 return (allow===origin||allow==='*')&&!h.has('set-cookie')&&!h.has('access-control-allow-credentials')&&/^application\/json(?:\s*;|$)/i.test(h.get('content-type')??'');
}
export function investReleaseEvidence(body,symbol,now){
 if(typeof body!=='string'||!body.length||body.length>300000)return false;
 try{
  const receipt=decodeInvestFilings(JSON.parse(body),symbol,now);
  // Annual and quarterly screens plus peer comparison are advertised together.
  return !!receipt&&receipt.annual.some(r=>r.values.revenue>0)&&receipt.quarter.some(r=>r.values.revenue>0);
 }catch{return false}
}
