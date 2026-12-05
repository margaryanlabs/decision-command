import {test} from "node:test";
import {catalog,contextKey,projectSentinelChart,selectSentinelPanels,sentinelAskReference} from "../src/domain/veto-sentinel-chart-reference.mjs";
function checks(){
 const anchor=1796464800000,now=anchor+1000,policy={maxAgeMs:60000};
 const scope={venue:"hyperliquid",market_type:"perp",instrument:"BTC",base:"BTC",quote:"USD",timeframe:"1h",anchor_close_ms:anchor,replay:false,intent:"REFERENCE"};
 const p={status:"READY_LOCAL",version:"copilot-local-context-v1",scope,sliceKey:"fixture",source:"Hyperliquid/candleSnapshot",focus:null,remote:"REFERENCE_ONLY"};
 const row={id:"LCX",state:"OBSERVED_FEATURES",score:null,tradeAuthorized:false,modelVersion:"fixture-v1",observedAt:anchor-1000,availableAt:anchor-500,coverage:"PARTIAL",evidenceIds:["fixture-evidence"],values:[{name:"spreadBps",unit:"BPS",value:2}]};
 const report={version:"sentinel-public-reference-v1",publicOnly:true,tradeAuthorized:false,score:null,probability:null,contextKey:contextKey(p),scope,chartSource:p.source,asOf:anchor-100,availableAt:anchor,indicators:[row]};
 const run=(r=report,c=p,t=now)=>projectSentinelChart(c,r,policy,t),v=run(),bad=x=>x.state==="INSUFFICIENT_DATA";
 const patch=x=>({...report,indicators:[{...row,...x}]});
 const t=[
 ["nine indicators",catalog.length===9],
 ["research reference",v.state==="RESEARCH_REFERENCE"],
 ["partial coverage",v.indicators.find(x=>x.id==="LCX").coverage==="PARTIAL"],
 ["missing SRI",v.indicators.find(x=>x.id==="SRI").state==="INSUFFICIENT_DATA"],
 ["no scores",v.score===null&&v.probability===null&&!v.tradeAuthorized],
 ["future availability",bad(run({...report,availableAt:anchor+1}))],
 ["future feature",bad(run(patch({availableAt:anchor+1})))],
 ["scope mismatch",bad(run({...report,scope:{...scope,quote:"USDT"}}))],
 ["slice retired",bad(run(report,{...p,sliceKey:"new"}))],
 ["focus retired",bad(run(report,{...p,focus:{kind:"CANDLE",closeTime:anchor-1}}))],
 ["replay",bad(run(report,{...p,scope:{...scope,replay:true},remote:"REPLAY_BLOCKED"}))],
 ["source mismatch",bad(run({...report,chartSource:"Binance/klines"}))],
 ["stale report",bad(run(report,p,now+60000))],
 ["private report",bad(run({...report,publicOnly:false}))],
 ["trade authorization",bad(run({...report,tradeAuthorized:true}))],
 ["fabricated score",bad(run({...report,score:80}))],
 ["duplicate row",bad(run({...report,indicators:[row,row]}))],
 ["evidence missing",bad(run(patch({evidenceIds:[]})))],
 ["duplicate evidence",bad(run(patch({evidenceIds:["x","x"]})))],
 ["wrong unit",bad(run(patch({values:[{name:"spreadBps",unit:"USD",value:2}]})))],
 ["negative spread",bad(run(patch({values:[{name:"spreadBps",unit:"BPS",value:-2}]})))],
 ["NaN",bad(run(patch({values:[{name:"spreadBps",unit:"BPS",value:NaN}]})))],
 ["out of range",bad(run(patch({values:[{name:"depthImbalance",unit:"RATIO",value:2}]})))],
 ["unknown metric",bad(run(patch({values:[{name:"hiddenPosition",unit:"USD",value:2}]})))],
 ["LPM withheld",bad(run({...report,indicators:[{...row,id:"LPM"}]}))],
 ["unavailable explicit cards",selectSentinelPanels(run(null),["LCX","PDI"],"Smart").every(x=>x.state==="INSUFFICIENT_DATA")&&selectSentinelPanels(run(null),["LCX","PDI"],"Smart").length===2],
 ["unavailable clean empty",selectSentinelPanels(run(null),["LCX"],"Clean").length===0],
 ["unavailable pro limit",selectSentinelPanels(run(null),catalog.map(x=>x.id),"Pro").length===4],
 ["unavailable cannot ask",sentinelAskReference(run(null),p,"LCX")===null],
 ["clean empty",selectSentinelPanels(v,["LCX"],"Clean").length===0],
 ["smart bounded",selectSentinelPanels(v,["LCX","LCI","LPM"],"Smart").length===2],
 ["pro bounded",selectSentinelPanels(v,catalog.map(x=>x.id),"Pro").length===4],
 ["duplicate selection",selectSentinelPanels(v,["LCX","LCX"],"Pro").length===0],
 ["ask local",sentinelAskReference(v,p,"LCX")?.remoteAllowed===false],
 ["ask no missing",sentinelAskReference(v,p,"SRI")===null],
 ["ask stale focus",sentinelAskReference(v,{...p,sliceKey:"changed"},"LCX")===null],
 ["ask no execution",sentinelAskReference(v,p,"LCX")?.tradeAuthorized===false],
 ["strip private fields",!("privateData" in run(patch({privateData:"secret"})).indicators.find(x=>x.id==="LCX"))],
 ["freeze",Object.isFrozen(v.indicators)&&Object.isFrozen(v.indicators.find(x=>x.id==="LCX").values[0])]
 ];
 for(const [n,ok] of t)if(!ok)throw Error(n);
 return t.length;
}
test("sentinel chart evidence and local ask projection",()=>{checks();});
