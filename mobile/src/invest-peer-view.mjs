// Adapter from the admitted mobile SEC projection into the original annual peer engine.
import {admittedInvestSymbol,SEC_MOBILE_ISSUERS} from './invest-filings-mobile.mjs';
export function peerChoices(symbol){return admittedInvestSymbol(symbol)?Object.keys(SEC_MOBILE_ISSUERS).filter(s=>s!==symbol):[]}
export function compareMobilePeers(base,peer,now,compareAnnualPeers){
 if(!peerChoices(base?.symbol).includes(peer?.symbol)||typeof compareAnnualPeers!=='function'||!Number.isSafeInteger(now)||now<1e12||now>4102444800000)return null;
 const adapt=v=>{
  if(v.cik!==SEC_MOBILE_ISSUERS[v.symbol]||!Number.isSafeInteger(v.receivedAt)||v.receivedAt<1e12||v.receivedAt>now||!Array.isArray(v.annual)||!v.annual.length||v.annual.length>5)return null;
  const statements=v.annual.map(r=>({start:r.start,end:r.end,filed:r.filed,filingUrl:r.url,values:r.values,freeCashFlow:r.fcf}));
  return {issuer:{symbol:v.symbol,cik:v.cik,name:v.symbol},statements};
 };
 const a=adapt(base),b=adapt(peer);if(!a||!b)return null;
 try{return compareAnnualPeers(a,b,new Date(now).toISOString().slice(0,10))}catch{return null}
}
