// Q035O: structural comparison only. No trading, signal, or prospective observation.
export function verifyWarmup(primary,secondary,t,asOf){
 const D=86400000,S=["BTCUSDT","BCHUSDT","DOGEUSDT","NEARUSDT"];
 const ok=(v,m)=>{if(!v)throw Error(m)},finite=x=>(typeof x==="number"||typeof x==="string"&&x.trim()!=="")&&Number.isFinite(Number(x));
 ok(Number.isSafeInteger(t)&&t%D===0&&t===Date.UTC(2026,11,1)&&Number.isSafeInteger(asOf)&&asOf>=t-D&&asOf<t,"WINDOW_OR_LATE");
 function parse(records){ok(Array.isArray(records)&&records.length===4,"UNIVERSE");const m=new Map();
 for(const r of records){ok(r&&S.includes(r.symbol)&&!m.has(r.symbol)&&Array.isArray(r.bars)&&r.bars.length===32,"SYMBOL_COVERAGE");
 for(let i=0;i<32;i++){const b=r.bars[i],u=t-(33-i)*D;ok(Array.isArray(b)&&b.length===12&&b[0]===u&&b[6]===u+D-1&&b[6]<asOf&&[1,2,3,4,5,7,8,9,10].every(k=>finite(b[k])),"CANDLE_SCHEMA");
 const [o,h,l,c,v,q,n,bv,bq]=[1,2,3,4,5,7,8,9,10].map(k=>Number(b[k]));ok(o>0&&h>0&&l>0&&c>0&&q>0&&v>0&&Number.isSafeInteger(n)&&n>=0&&bv>=0&&bv<=v&&bq>=0&&bq<=q&&h>=Math.max(o,c,l)&&l<=Math.min(o,c),"CANDLE_VALUES");
 }m.set(r.symbol,r.bars);}
 return m;}
 const a=parse(primary),b=parse(secondary);
 const fields=[0,1,2,3,4,5,6,7,8,9,10],mismatches=[];
 for(const s of S)for(let i=0;i<32;i++)for(const k of fields){if(Number(a.get(s)[i][k])!==Number(b.get(s)[i][k]))mismatches.push({symbol:s,index:i,field:k});}
 return {classification:"SAME_VENUE_ENDPOINT_COMPARISON_ONLY",symbols:4,candles:128,comparedFields:128*fields.length,mismatches,matched:mismatches.length===0,externalSourcesVerified:false,signalComputed:false,holdoutActivated:false,executionAuthorized:false};
}
