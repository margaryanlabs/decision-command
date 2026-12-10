/** Read-only LCX observation of a Hyperliquid L2 snapshot. Not a risk index. */
import {createHash} from 'node:crypto';
const hash=s=>createHash('sha256').update(s,'utf8').digest('hex');
const MAX_AGE=15000,MAX_REQUEST=6500,BAND_BPS=25;
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const positive=x=>typeof x==='string'&&/^(?:\d+)(?:\.\d+)?$/.test(x)&&x.length<=64&&Number.isFinite(Number(x))&&Number(x)>0;
const stamp=x=>Number.isSafeInteger(x)&&x>0;
const boundary={component:'LCX',source:'Hyperliquid/l2Book',admission:'NOT_ADMITTED',rightsStatus:'UNREVIEWED',providerAttested:false,score:null,probability:null,tradeAuthorized:false};
export function observeSentinelLiquidity(text,symbol,requestedAt,receivedAt,now){
 const fail=reason=>({...boundary,status:'UNAVAILABLE',reason,observation:null});
 if(typeof symbol!=='string'||!/^[A-Za-z0-9_][A-Za-z0-9_-]{0,21}$/.test(symbol)||typeof text!=='string'||text.length>65536||![requestedAt,receivedAt,now].every(stamp)||receivedAt<requestedAt||receivedAt-requestedAt>MAX_REQUEST||now<receivedAt||now-receivedAt>MAX_AGE)return fail('INVALID_REQUEST_OR_CLOCK');
 let raw;try{raw=JSON.parse(text);}catch{return fail('INVALID_JSON');}
 if(!object(raw)||raw.coin!==symbol||!stamp(raw.time)||raw.time>receivedAt||now-raw.time>MAX_AGE||!Array.isArray(raw.levels)||raw.levels.length!==2)return fail('INVALID_OR_STALE_BOOK');
 const sides=[];
 for(const [i,side] of raw.levels.entries()){
  if(!Array.isArray(side)||side.length<1||side.length>20)return fail('INVALID_LEVEL_COUNT');
  const levels=[];
  for(const l of side){
   if(!object(l)||!positive(l.px)||!positive(l.sz)||!Number.isSafeInteger(l.n)||l.n<1)return fail('INVALID_LEVEL');
   const px=Number(l.px),sz=Number(l.sz),quote=px*sz,prev=levels.at(-1);
   if(!Number.isFinite(quote)||quote<=0||(prev&&(i===0?prev.px<=px:prev.px>=px)))return fail('UNORDERED_OR_INVALID_LEVEL');
   levels.push({px,sz,quote});
  }
  sides.push(levels);
 }
 const [bids,asks]=sides,bestBid=bids[0].px,bestAsk=asks[0].px;
 if(bestBid>=bestAsk)return fail('LOCKED_OR_CROSSED_BOOK');
 const mid=bestBid/2+bestAsk/2,spreadBps=(bestAsk-bestBid)/mid*10000;
 if(!Number.isFinite(mid)||mid<=0||!Number.isFinite(spreadBps)||spreadBps<=0)return fail('INVALID_SPREAD');
 const lower=mid*(1-BAND_BPS/10000),upper=mid*(1+BAND_BPS/10000);
 if(!Number.isFinite(upper)||lower<=0||lower>=mid||upper<=mid)return fail('INVALID_BAND');
 const sideDepth=(rows,bid)=>{
  const inside=rows.filter(r=>bid?r.px>=lower:r.px<=upper);
  const sum=inside.reduce((s,r)=>s+r.quote,0);
  // A returned level strictly beyond the band is needed to demonstrate coverage.
  // Fewer than 20 returned levels does not attest absence of more liquidity.
  const edge=rows.at(-1).px;
  return {returnedLevels:rows.length,inBandLevels:inside.length,visibleQuote:sum,bandCovered:bid?edge<lower:edge>upper};
 };
 const bid=sideDepth(bids,true),ask=sideDepth(asks,false);
 if(!Number.isFinite(bid.visibleQuote)||!Number.isFinite(ask.visibleQuote))return fail('INVALID_NOTIONAL');
 const covered=bid.bandCovered&&ask.bandCovered,total=bid.visibleQuote+ask.visibleQuote;
 if(!Number.isFinite(total))return fail('INVALID_NOTIONAL');
 const metrics={spreadBps,nearTouchBidQuote:bid.bandCovered?bid.visibleQuote:null,nearTouchAskQuote:ask.bandCovered?ask.visibleQuote:null,depthImbalance:covered&&total>0?(bid.visibleQuote-ask.visibleQuote)/total:null};
 const body={schema:'SENTINEL_L2_OBSERVATION_V1',symbol,requestedAt,receivedAt,sourceTime:raw.time,bandBps:BAND_BPS,mid,bestBid,bestAsk,bid,ask,metrics,decodedTextSha256:hash(text),rightsStatus:'UNREVIEWED',providerAttested:false};
 return {...boundary,status:'OBSERVED',reason:covered?'DESCRIPTIVE_ONLY':'TRUNCATED_BAND',observation:{...body,receiptSha256:hash(JSON.stringify(body))}};
}
