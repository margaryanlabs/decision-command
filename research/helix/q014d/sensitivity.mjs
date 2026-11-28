export function executionSensitivity(symbol,book){
 const deny=reason=>({symbol,classification:"DISPLAYED_DEPTH_SENSITIVITY_ONLY",status:"WAIT",reason,sourceVerified:false,fillVerified:false,paperAuthorized:false,liveAuthorized:false});
 const pos=x=>typeof x==="string"&&/^\d+(?:\.\d+)?$/.test(x)&&Number.isFinite(Number(x))&&Number(x)>0;
 if(!["BTCUSDT","ETHUSDT","SOLUSDT"].includes(symbol)||!book||!Number.isSafeInteger(book.E)||book.E<=0||!Number.isSafeInteger(book.T)||book.T<=0||book.T>book.E||!Number.isSafeInteger(book.lastUpdateId)||book.lastUpdateId<=0)return deny("BOOK_IDENTITY");
 const parse=(a,d)=>{if(!Array.isArray(a)||a.length!==20||a.some((r,i)=>!Array.isArray(r)||r.length!==2||!r.every(pos)||(i>0&&d*(Number(r[0])-Number(a[i-1][0]))<=0)))return null;return a.map(([p,q])=>({p:Number(p),q:Number(q)}));};
 const bids=parse(book.bids,-1),asks=parse(book.asks,1);if(!bids||!asks)return deny("BOOK_LEVELS");
 const bid=bids[0].p,ask=asks[0].p,mid=bid/2+ask/2;if(!(ask>bid&&mid>0&&Number.isFinite(mid)))return deny("CROSSED_OR_INVALID_BOOK");
 const sweeps=[];
 for(const target of [1000,10000,50000])for(const side of ["BUY","SELL"]){
  const levels=side==="BUY"?asks:bids,sign=side==="BUY"?1:-1,touch=levels[0].p,qty=target/mid;
  if(!Number.isFinite(qty)||qty<=0)return deny("INVALID_QUANTITY");
  const scenarios=[1,.5].map(fraction=>{
   let filled=0,quote=0,used=0;const maxAdverseBps=25;
   for(const l of levels){if(sign*(l.p/mid-1)*10000>maxAdverseBps+1e-9)break;const take=Math.min(qty-filled,l.q*fraction);if(take<=0)break;filled+=take;quote+=take*l.p;used++;if(filled>=qty)break;}
   const remaining=Math.max(0,qty-filled),full=filled>0&&remaining<=qty*1e-12,vwap=filled>0?quote/filled:null;
   const touchBps=sign*(touch/mid-1)*10000,depthBps=vwap===null?null:sign*(vwap-touch)/mid*10000,adverseBps=vwap===null?null:sign*(vwap/mid-1)*10000;
   return {fraction,maxAdverseBps,status:full?"FULL_DISPLAYED_PROXY":"INSUFFICIENT_BOUNDED_DEPTH",requestedQty:qty,filledQty:filled,unfilledQty:remaining,coverage:filled/qty,levelsUsed:used,vwap,quoteNotional:quote,touchBps,depthBps,adverseBps,fullTargetCostUsd:full?sign*(quote-filled*mid):null};
  });
  for(const s of scenarios){if(![s.requestedQty,s.filledQty,s.unfilledQty,s.coverage,s.quoteNotional,s.touchBps,...[s.vwap,s.depthBps,s.adverseBps,s.fullTargetCostUsd].filter(x=>x!==null)].every(Number.isFinite)||s.coverage<0||s.coverage>1+1e-12||(s.adverseBps!==null&&(s.adverseBps<0||s.adverseBps>25+1e-8||Math.abs(s.touchBps+s.depthBps-s.adverseBps)>1e-8)))return deny("NONFINITE_OR_INCONSISTENT_ECONOMICS");}
  if(scenarios[1].filledQty>scenarios[0].filledQty+qty*1e-12||(scenarios.every(s=>s.status==="FULL_DISPLAYED_PROXY")&&scenarios[1].adverseBps+1e-8<scenarios[0].adverseBps))return deny("STRESS_MONOTONICITY");
  sweeps.push({targetMidNotional:target,side,scenarios});
 }
 return {...deny("SNAPSHOT_ONLY_NOT_EXECUTION_EVIDENCE"),exchangeTime:book.E,lastUpdateId:book.lastUpdateId,mid,bid,ask,spreadBps:(ask-bid)/mid*10000,sweeps};
}
