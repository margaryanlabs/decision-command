import {replaySession} from "../q010e/replay.mjs";
export function evaluate(tape,features){
 const base={classification:"HYPOTHESIS_REPLAY_ONLY",paperAuthorized:false,liveAuthorized:false};
 if(!Array.isArray(tape)||!Array.isArray(features)||!tape.length||tape.length>20000)return {...base,status:"REJECTED",reason:"INVALID_TAPE"};
 const tradeIndices=new Map(),quotes=[];let flow=[],lastArrival=0;
 for(let i=0;i<tape.length;i++){const e=tape[i];if(!e||!Number.isSafeInteger(e.receivedAt)||e.receivedAt<lastArrival)return {...base,status:"REJECTED",reason:"ARRIVAL_ORDER"};lastArrival=e.receivedAt;
 if(e.kind==="quote")quotes.push({...e,index:i});else if(e.kind==="trade"){if(tradeIndices.has(e.id)||!Number.isFinite(e.price*e.qty)||e.price*e.qty<=0)return {...base,status:"REJECTED",reason:"TRADE_ID_OR_NOTIONAL"};flow.push(e);while(flow.length&&flow[0].t<e.t-1000)flow.shift();tradeIndices.set(e.id,{index:i,turnover:flow.reduce((s,x)=>s+x.price*x.qty,0)});}else return {...base,status:"REJECTED",reason:"UNKNOWN_RECORD"};}
 if(features.length!==tradeIndices.size||new Set(features.map(f=>f.featureId)).size!==features.length)return {...base,status:"REJECTED",reason:"FEATURE_IDENTITY"};
 const results=[];
 for(const hypothesis of ["FLOW_ALIGNMENT","FLOW_DIVERGENCE"]){
 let blockedUntil=0,skippedOverlap=0;const events=[];
 for(const f of features){const t=tradeIndices.get(f.featureId);if(!t||f.availableAt!==tape[t.index].receivedAt)return {...base,status:"REJECTED",reason:"FEATURE_TIME"};
 if(f.status!=="DESCRIPTIVE_ONLY"||![f.flow1sImbalance,f.depthImbalance,f.quoteAgeMs,f.spreadBps,t.turnover].every(Number.isFinite)||Math.abs(f.flow1sImbalance)<.75||Math.abs(f.flow1sImbalance)>1||Math.abs(f.depthImbalance)<.30||Math.abs(f.depthImbalance)>1||f.quoteAgeMs<0||f.quoteAgeMs>250||f.spreadBps<=0||f.spreadBps>3||t.turnover<10000)continue;
 const aligned=Math.sign(f.flow1sImbalance)===Math.sign(f.depthImbalance);if(aligned!==(hypothesis==="FLOW_ALIGNMENT"))continue;
 if(f.availableAt<=blockedUntil){skippedOverlap++;continue;}
 const side=Math.sign(f.flow1sImbalance)*(aligned?1:-1),entry=quotes.find(q=>q.index>t.index&&q.receivedAt>=f.availableAt+250&&q.receivedAt<=f.availableAt+1000),row={featureId:f.featureId,signalAt:f.availableAt,side,turnover:t.turnover};
 if(!entry){events.push({...row,status:"MISSING_ENTRY"});blockedUntil=f.availableAt+1000;continue;}
 blockedUntil=entry.receivedAt+5500;
 const exit=quotes.find(q=>q.index>entry.index&&q.receivedAt>=entry.receivedAt+5000&&q.receivedAt<=entry.receivedAt+5500);
 if(!exit){events.push({...row,status:"MISSING_EXIT"});continue;}
 const ep=side===1?entry.ask:entry.bid,xp=side===1?exit.bid:exit.ask,eq=side===1?entry.askQty:entry.bidQty,xq=side===1?exit.bidQty:exit.askQty;
 if(![ep,xp,eq,xq].every(v=>Number.isFinite(v)&&v>0)){events.push({...row,status:"INVALID_QUOTE"});continue;}
 if(Math.floor(entry.t/28800000)!==Math.floor(exit.t/28800000)||Math.floor(entry.receivedAt/28800000)!==Math.floor(exit.receivedAt/28800000)){events.push({...row,status:"FUNDING_BOUNDARY_UNKNOWN"});continue;}
 const qty=100/ep;if(eq<qty||xq<qty){events.push({...row,status:"INSUFFICIENT_DISPLAYED_SIZE"});continue;}
 const gross=side*qty*(xp-ep),turnover=qty*(ep+xp),net=[5,10].map(bps=>({bps,netBps:(gross-turnover*bps/10000)*100}));
 if(![gross,turnover,...net.map(x=>x.netBps)].every(Number.isFinite)){events.push({...row,status:"INVALID_ECONOMICS"});continue;}
 events.push({...row,status:"QUOTE_PROXY",entryAt:entry.receivedAt,exitAt:exit.receivedAt,entryPrice:ep,exitPrice:xp,qty,grossBps:gross*100,costs:net});
 }
 const completed=events.filter(e=>e.status==="QUOTE_PROXY"),missing=events.length-completed.length;
 results.push({hypothesis,events,signals:events.length,completed:completed.length,missing,skippedOverlap,meanNetBps:completed.length&&!missing?[5,10].map((bps,i)=>({bps,mean:completed.reduce((s,e)=>s+e.costs[i].netBps,0)/completed.length})):null,cashMeanBps:0});
 }
 return {...base,status:"RESEARCH_ONLY",results};
}
export function study(records,symbol){const replay=replaySession(records,symbol);if(replay.status!=="RESEARCH_ONLY")return {status:"REJECTED",reason:replay.reason,paperAuthorized:false,liveAuthorized:false};return evaluate(replay.tape,replay.features);}
