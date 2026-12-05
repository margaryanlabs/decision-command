// Q010D: bounded causal offline replay, no execution authority.
export function fuseTape(tape,symbol){
 const bad=reason=>({status:"REJECTED",reason,features:[],labels:[],liveAuthorized:false,paperAuthorized:false});
 if(!["BTCUSDT","ETHUSDT","SOLUSDT"].includes(symbol)||!Array.isArray(tape)||!tape.length||tape.length>20000)return bad("INVALID_TAPE");
 const horizons=[1000,5000,30000],features=[],labels=[],quotes=[],pending=[],flow=[];let lastArrival=0,lastQuote=0,lastTrade=0,lastId=null,session=null,cvd=0;
 const time=x=>Number.isSafeInteger(x)&&x>0,positive=x=>typeof x==="number"&&Number.isFinite(x)&&x>0;
 for(let i=0;i<tape.length;i++){
 const e=tape[i];if(!e||e.symbol!==symbol||typeof e.session!=="string"||!e.session||!time(e.receivedAt)||!time(e.t)||e.receivedAt<lastArrival||e.t>e.receivedAt+500||e.receivedAt-e.t>500)return bad("IDENTITY_OR_CLOCK");
 if(session!==null&&session!==e.session)return bad("SESSION_BOUNDARY");session=e.session;lastArrival=e.receivedAt;
 if(e.kind==="quote"){
 if(e.synced!==true||!positive(e.bid)||!positive(e.ask)||e.bid>=e.ask||!positive(e.bidQty)||!positive(e.askQty)||e.t<lastQuote)return bad("INVALID_QUOTE");lastQuote=e.t;
 const mid=(e.bid+e.ask)/2;if(!positive(mid))return bad("INVALID_MID");const q={t:e.t,receivedAt:e.receivedAt,mid,bid:e.bid,ask:e.ask,bidQty:e.bidQty,askQty:e.askQty,index:i};quotes.push(q);
 for(let j=pending.length-1;j>=0;j--){const p=pending[j],target=p.tradeTime+p.horizon;if(q.t<target)continue;if(q.t<=target+500){const move=p.side*(q.mid/p.preMid-1)*10000,mark=p.side*(q.mid/p.tradePrice-1)*10000;labels.push({featureId:p.featureId,horizonMs:p.horizon,observedAt:q.receivedAt,quoteTime:q.t,signedMidMoveBps:move,aggressorMarkoutBps:mark,passiveMarkoutBps:-mark});}else labels.push({featureId:p.featureId,horizonMs:p.horizon,observedAt:null,quoteTime:null,signedMidMoveBps:null,aggressorMarkoutBps:null,passiveMarkoutBps:null});pending.splice(j,1);}
 }else if(e.kind==="trade"){
 if(!Number.isSafeInteger(e.id)||e.id<0||lastId!==null&&e.id!==lastId+1||e.t<lastTrade||typeof e.buyerIsMaker!=="boolean"||!positive(e.price)||!positive(e.qty))return bad("INVALID_TRADE_OR_GAP");
 lastId=e.id;lastTrade=e.t;const side=e.buyerIsMaker?-1:1,notional=e.price*e.qty;if(!positive(notional))return bad("INVALID_NOTIONAL");cvd+=side*notional;if(!Number.isFinite(cvd))return bad("INVALID_CVD");flow.push({t:e.t,signed:side*notional,notional});while(flow.length&&flow[0].t<e.t-1000)flow.shift();
 let q=null;for(let j=quotes.length-1;j>=0;j--){if(quotes[j].t<=e.t){q=quotes[j];break;}}
 const total=flow.reduce((s,v)=>s+v.notional,0),signed=flow.reduce((s,v)=>s+v.signed,0);
 if(!Number.isFinite(total)||!Number.isFinite(signed))return bad("FLOW_OVERFLOW");
 const f={featureId:e.id,tradeTime:e.t,availableAt:e.receivedAt,side,price:e.price,notional,cvdQuote:cvd,flow1sSignedQuote:signed,flow1sImbalance:signed/total,preMid:null,quoteAgeMs:null,depthImbalance:null,spreadBps:null,status:"NO_CAUSAL_QUOTE"};
 if(q&&e.t-q.t<=500){f.preMid=q.mid;f.quoteAgeMs=e.t-q.t;f.depthImbalance=(q.bidQty-q.askQty)/(q.bidQty+q.askQty);f.spreadBps=(q.ask-q.bid)/q.mid*10000;f.status="DESCRIPTIVE_ONLY";for(const h of horizons)pending.push({featureId:e.id,tradeTime:e.t,horizon:h,side,preMid:q.mid,tradePrice:e.price});if(pending.length>2000)return bad("PENDING_OVERFLOW");}
 else for(const h of horizons)labels.push({featureId:e.id,horizonMs:h,observedAt:null,quoteTime:null,signedMidMoveBps:null,aggressorMarkoutBps:null,passiveMarkoutBps:null});
 features.push(f);
 }else return bad("UNKNOWN_EVENT");
 }
 for(const p of pending)labels.push({featureId:p.featureId,horizonMs:p.horizon,observedAt:null,quoteTime:null,signedMidMoveBps:null,aggressorMarkoutBps:null,passiveMarkoutBps:null});
 labels.sort((a,b)=>a.featureId-b.featureId||a.horizonMs-b.horizonMs);return {status:"RESEARCH_ONLY",features,labels,liveAuthorized:false,paperAuthorized:false};
}
