import {replayPair} from "../q011b/replay.mjs";
import {stability,advance} from "../q011c/stability.mjs";
export function summarize(events,states,expected,expectedStable){
 if(!Array.isArray(events)||events.length!==expected.eventCount||!(states instanceof Map))throw Error("EVENT_COUNT");
 let stable=0,lastExit=-Infinity;
 for(const e of events){if(!Number.isSafeInteger(e.entry)||!Number.isSafeInteger(e.exit)||e.exit-e.entry!==6*14400000||e.entry<lastExit||![e.gross,e.funding,e.turnover].every(Number.isFinite)||e.turnover<=0||!["STABLE","BREAK","UNKNOWN","WARMUP"].includes(states.get(e.entry)))throw Error("INVALID_EVENT");lastExit=e.exit;if(states.get(e.entry)==="STABLE")stable++;}
 if(stable!==expectedStable.passedEvents||events.length-stable!==expectedStable.vetoedEvents||events.length!==expectedStable.originalEvents)throw Error("STABILITY_COUNT");
 const n=events.length;
 const rows=[10,25].flatMap((bps,k)=>["reversion","continuation"].map((direction,j)=>{
 const net=e=>(j?-1:1)*(e.gross+e.funding)*10000-e.turnover*bps;
 const group=a=>{const sum=a.reduce((s,e)=>s+net(e),0);return {count:a.length,netBpsSum:sum,meanPerExecutedBps:a.length?sum/a.length:null,meanPerOpportunityBps:n?sum/n:null};};
 const all=group(events),yes=group(events.filter(e=>states.get(e.entry)==="STABLE")),no=group(events.filter(e=>states.get(e.entry)!=="STABLE")),m=expected.costs[k][direction];
 if(m.count!==n||!Number.isFinite(m.netCumulativeBps)||Math.abs(all.netBpsSum-m.netCumulativeBps)>1.1e-6)throw Error("ECONOMIC_RECONCILIATION");
 return {bps,direction,all,stable:yes,nonStable:no,cash:{count:0,netBpsSum:0,meanPerOpportunityBps:n?0:null},stableMinusAllPerOpportunityBps:n?(yes.netBpsSum-all.netBpsSum)/n:null};
 }));
 return {opportunities:n,stable,vetoed:n-stable,rows};
}
export function runRegimeStudy(data,b,c){return b.results.map((p,j)=>{if(c.results[j].pair!==p.pair)throw Error("PAIR_IDENTITY");const [a,z]=p.pair.split("/");return {pair:p.pair,windows:p.windows.map((w,i)=>{const cw=c.results[j].windows[i];if(w.start!==cw.start||w.end!==cw.end)throw Error("WINDOW_IDENTITY");const A=data[a].bars.filter(x=>x.t>=w.start&&x.t<w.end),B=data[z].bars.filter(x=>x.t>=w.start&&x.t<w.end),states=new Map();let state=null;for(let k=0;k<A.length;k++){state=advance(state,stability(A.slice(Math.max(0,k-121),k),B.slice(Math.max(0,k-121),k),A[k].t));states.set(A[k].t,state.gated);}return {start:w.start,end:w.end,...summarize(replayPair(data[a],data[z],w.start,w.end).events,states,w,cw)};})};});}
