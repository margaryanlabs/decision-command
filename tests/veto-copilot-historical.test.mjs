import {test} from 'node:test';
import assert from 'node:assert/strict';
import {historicalPrefix,projectHistoricalDelta} from '../src/domain/veto-copilot-historical.mjs';
function cases(check){
 const t=1800000000000,step=300000,rows=Array.from({length:72},(_,i)=>({openTime:t+i*step,closeTime:t+(i+1)*step-1,open:100,high:102,low:98,close:100,volume:1,trades:1})),last=rows.at(-1).closeTime;
 const c={replaying:true,interval:"5m",asOf:last+1,result:{status:"READY",rows,lastCloseTime:last}},p={status:"READY_LOCAL",remote:"REPLAY_BLOCKED",source:"Hyperliquid/candleSnapshot",sliceKey:"slice",scope:{replay:true,anchor_close_ms:last+1,timeframe:"5m"}};
 const run=(x=c,y=p,b=12)=>historicalPrefix(x,y,b),prefix=run();
 check(prefix.status==="READY_PREFIX"&&prefix.earlierClose===rows[59].closeTime,"exact earlier prefix");
 check(run({...c,replaying:false}).reason==="CONTEXT","live denied");
 check(run(c,{...p,scope:{...p.scope,anchor_close_ms:last}}).reason==="CONTEXT","wrong cutoff");
 check(run(c,p,24).reason==="INSUFFICIENT","warmup");
 check(run({...c,result:{...c.result,rows:[...rows.slice(0,20),...rows.slice(21)]}},p,5).reason==="NONCONTIGUOUS_OR_INVALID","gap");
 check(run({...c,result:{...c.result,rows:[...rows.slice(0,-1),{...rows.at(-1),closeTime:last+1}]}}).status==="UNAVAILABLE","future");
 const result=(r,d)=>({status:"READY",rows:r,lastCloseTime:r.at(-1).closeTime,latestPrice:r.at(-1).close,direction:d});
 const d={status:"READY",barsBack:12,earlierTime:prefix.earlierClose,currentTime:last,before:result(rows.slice(0,-12),"UP"),after:result(rows,"DOWN"),change:{pricePct:0,atrPct:null,rsiPoints:2,directionBefore:"UP",directionAfter:"DOWN",directionChanged:true},levelEvents:[]};
 const report=projectHistoricalDelta(prefix,d);
 check(report.status==="HISTORICAL_RECONSTRUCTION"&&report.change.directionAfter==="DOWN","comparison");
 check(report.recordedForecast===false&&report.historicalVintageVerified===false&&!report.tradeAuthorized,"limitations");
 check(projectHistoricalDelta(prefix,{...d,before:result(rows,"UP")}).reason==="DELTA_MISMATCH","future in earlier");
 check(projectHistoricalDelta(prefix,{...d,before:result([{...rows[0],volume:2},...rows.slice(1,-12)],"UP")}).reason==="DELTA_MISMATCH","repaired prefix");
 check(projectHistoricalDelta(prefix,{...d,levelEvents:[{kind:"ADDED",side:"support",before:null,after:{kind:"support",price:99,lastTime:last+1}}]}).reason==="DELTA_MISMATCH","future level");
 check(Object.isFrozen(prefix.rows[0])&&Object.isFrozen(report.change),"immutable");
}
test('COP-022A bounded replay prefix and result',()=>cases((ok,l)=>assert.ok(ok,l)));
