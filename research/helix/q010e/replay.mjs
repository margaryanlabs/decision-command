// Q010E bounded offline integration; no trading authority.
import {createDepthSync} from "../q010c/depth-sync.mjs";
import {fuseTape} from "../q010d/fusion.mjs";
export function replaySession(records,symbol){
 const reject=reason=>({status:"REJECTED",reason,tape:[],features:[],labels:[],liveAuthorized:false,paperAuthorized:false});
 if(!["BTCUSDT","ETHUSDT","SOLUSDT"].includes(symbol)||!Array.isArray(records)||!records.length||records.length>20000)return reject("INVALID_RECORDS");
 const sync=createDepthSync(symbol),tape=[],seen=new Map();let session=null,lastAt=0,lastTrade=null,lastTradeTime=0,ignoredBeforeBridge=0,duplicateDepth=0,snapshotSeen=false;
 const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==="object"?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
 function publish(at){const v=sync.view(at);if(v.state==="RESYNC_REQUIRED")throw Error(v.reason);if(v.state!=="SYNCED")return;const b=v.book,[[bp,bq]]=b.bids,[[ap,aq]]=b.asks;tape.push({kind:"quote",symbol,session,t:b.E,receivedAt:at,synced:true,bid:Number(bp),ask:Number(ap),bidQty:Number(bq),askQty:Number(aq)});}
 try{for(const r of records){
 if(!r||r.symbol!==symbol||typeof r.session!=="string"||!r.session||!Number.isSafeInteger(r.receivedAt)||r.receivedAt<=0||r.receivedAt<lastAt)return reject("IDENTITY_OR_ARRIVAL");
 if(session!==null&&r.session!==session)return reject("SESSION_BOUNDARY");session=r.session;lastAt=r.receivedAt;
 if(r.kind==="disconnect"||r.kind==="resync")return reject("DISCONTINUITY");
 if(r.kind==="snapshot"){if(snapshotSeen)return reject("REPEATED_SNAPSHOT");snapshotSeen=true;const v=sync.anchor(r.data,lastAt);if(v.state==="RESYNC_REQUIRED")return reject(v.reason);publish(lastAt);}
 else if(r.kind==="depth"){const e=r.data;if(!e||e.s!==symbol||!Number.isSafeInteger(e.u))return reject("DEPTH_IDENTITY");const key=e.u,fingerprint=JSON.stringify(canonical(e));if(seen.has(key)){if(seen.get(key)!==fingerprint)return reject("CONFLICTING_DEPTH_ID");duplicateDepth++;continue;}seen.set(key,fingerprint);const previous=sync.status().lastUpdateId,v=sync.push(e,lastAt);if(v.state==="RESYNC_REQUIRED")return reject(v.reason);if(v.state==="SYNCED"&&(previous!==v.lastUpdateId||!tape.length))publish(lastAt);}
 else if(r.kind==="aggTrade"){const e=r.data;if(!e||e.e!=="aggTrade"||e.s!==symbol||!Number.isSafeInteger(e.a)||e.a<0||!Number.isSafeInteger(e.T)||e.T<=0||!Number.isSafeInteger(e.E)||e.E<e.T||e.E>lastAt+500||lastAt-e.T>500||e.T>lastAt+500||typeof e.m!=="boolean"||[e.p,e.q].some(v=>typeof v!=="string"||!v.trim()||!Number.isFinite(Number(v))||Number(v)<=0))return reject("INVALID_AGG_TRADE");
 if(lastTrade!==null&&(e.a!==lastTrade+1||e.T<lastTradeTime))return reject("TRADE_GAP_OR_REGRESSION");lastTrade=e.a;lastTradeTime=e.T;
 const v=sync.view(lastAt);if(v.state==="RESYNC_REQUIRED")return reject(v.reason);if(v.state!=="SYNCED"){ignoredBeforeBridge++;continue;}
 tape.push({kind:"trade",symbol,session,t:e.T,receivedAt:lastAt,id:e.a,price:Number(e.p),qty:Number(e.q),buyerIsMaker:e.m});}
 else return reject("UNKNOWN_RECORD");
 }
 if(!snapshotSeen||sync.status().state!=="SYNCED"||!tape.some(e=>e.kind==="trade"))return reject("INSUFFICIENT_SYNCED_TAPE");
 const f=fuseTape(tape,symbol);if(f.status==="REJECTED")return reject(f.reason);
 return {...f,tape,ignoredBeforeBridge,duplicateDepth,session};
 }catch(e){return reject(String(e.message??e));}
}
export function describeFusion(f){
 if(!f||f.status!=="RESEARCH_ONLY")return {status:"REJECTED",reason:"INVALID_FUSION",liveAuthorized:false,paperAuthorized:false};
 const features=f.features,labels=f.labels,summary=[1000,5000,30000].map(h=>{const a=labels.filter(x=>x.horizonMs===h),ok=a.filter(x=>Number.isFinite(x.aggressorMarkoutBps));return {horizonMs:h,count:ok.length,missing:a.length-ok.length,missingFraction:a.length?(a.length-ok.length)/a.length:null,meanAggressorBps:ok.length?ok.reduce((s,x)=>s+x.aggressorMarkoutBps,0)/ok.length:null,meanPassiveBps:ok.length?ok.reduce((s,x)=>s+x.passiveMarkoutBps,0)/ok.length:null};});
 const candidates=[];for(let i=0;i<features.length;i++){const x=features[i];if(x.status!=="DESCRIPTIVE_ONLY")continue;const window=features.slice(0,i+1).filter(y=>y.tradeTime>=x.tradeTime-1000),q=window.filter(y=>y.status==="DESCRIPTIVE_ONLY");if(q.length<2)continue;const gross=window.reduce((s,y)=>s+y.notional,0),imbalance=x.flow1sImbalance,move=(x.preMid/q[0].preMid-1)*10000;if(gross>=10000&&Math.abs(imbalance)>=.75&&Math.abs(move)<=1)candidates.push({featureId:x.featureId,availableAt:x.availableAt,grossQuote:gross,imbalance,midMoveBps:move,classification:"ABSORPTION_CANDIDATE_NOT_PROOF"});}
 return {status:"DESCRIPTIVE_ONLY",featureCount:features.length,summary,candidates,liveAuthorized:false,paperAuthorized:false};
}
