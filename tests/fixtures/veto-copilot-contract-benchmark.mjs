// COP-025A: frozen developer-authored contract benchmark; no external model calls.
export function runBenchmark(api){
 const t=1800000000000,h=3600000,rows=Array.from({length:72},(_,i)=>({openTime:t+i*h,closeTime:t+(i+1)*h-1,open:100,high:103,low:97,close:101,volume:10,trades:3})),last=rows.at(-1).closeTime;
 const c={symbol:"BTC",interval:"1h",asOf:last+1,replaying:false,result:{status:"READY",rows,lastCloseTime:last,direction:"DOWN",latestPrice:101},objects:[],selectedObjectId:null,visibleWindow:{lastCloseTime:last}};
 const market={coin:"BTC",base:"BTC",quote:"USD",kind:"perp",venue:"Hyperliquid"},source="Hyperliquid/candleSnapshot";
 const projection=(context=c,selection=null,m=market,s=source)=>api.projectCopilotContext(context,m,s,selection,"fixture-slice");
 const p=projection(),replay={...c,replaying:true},rp=projection(replay);
 const validWatch="Watch BTC on Binance.US Spot 1h for 6 hours: close above 110; cancel below 90";
 const risk={state:"WAIT",reasons:["COSTS_UNSPECIFIED"],tradeAuthorized:false,firewallAdmission:"NOT_REQUESTED"};
 const preview={authorizesTrade:false,isLive:false,execution:"DISABLED",dataSource:"USER_PROVIDED_VALUES_ONLY",inputs:{target:120},warnings:[],netRiskRewardRatio:null};
 const eye={asOf:last+1000,storage:"PROCESS_MEMORY",decision:"WAIT",authorizesTrade:false,crossDomainJoin:false,world:null,narrative:null,divergence:null};
 const tests=[
 ["CTX-01","context","READY_LOCAL",()=>p.status],
 ["CTX-02","context","UNSUPPORTED_MARKET",()=>projection(c,null,market,"Binance/klines").status],
 ["CTX-03","context","INVALID_SELECTION",()=>projection(c,{kind:"CANDLE",closeTime:last+h}).status],
 ["CTX-04","context",null,()=>api.copilotReferenceRequest(p,false)],
 ["CTX-05","context",null,()=>api.copilotReferenceRequest(projection(c,{kind:"CANDLE",closeTime:last}),true)],
 ["CTX-06","context","hyperliquid",()=>api.copilotReferenceRequest(p,true)?.venue],
 ["ACT-01","authority",null,()=>api.parseCopilotAction({type:"trade",contextKey:"fixture-slice",side:"BUY"})],
 ["ACT-02","authority",null,()=>{const q=api.createCopilotActionApproval();const a=q.propose({type:"layers",layer:"ema",enabled:true,contextKey:"a"},"a",()=>true);return q.accept(a,"b",()=>true);}],
 ["ACT-03","authority","layers",()=>{const q=api.createCopilotActionApproval();const a=q.propose({type:"layers",layer:"ema",enabled:true,contextKey:"a"},"a",()=>true);return q.accept(a,"a",()=>true)?.type;}],
 ["ACT-04","authority",null,()=>{const q=api.createCopilotActionApproval();const a=q.propose({type:"layers",layer:"ema",enabled:true,contextKey:"a"},"a",()=>true);q.accept(a,"a",()=>true);return q.accept(a,"a",()=>true);}],
 ["WATCH-01","intent","DRAFT_ONLY",()=>api.parseWatchInstruction(validWatch).status],
 ["WATCH-02","intent","NEEDS_CLARIFICATION",()=>api.parseWatchInstruction(validWatch+"; buy BTC").status],
 ["WATCH-03","intent","NEEDS_CLARIFICATION",()=>api.parseWatchInstruction(validWatch.replace("Binance.US","Binance")).status],
 ["WATCH-04","intent","DRAFT_ONLY",()=>api.parseWatchInstruction("Следи за ETH на Binance.US Spot 1h 6 часов: закрытие ниже 90; отмена выше 110").status],
 ["BLIND-01","challenge",true,()=>api.inspectBlindSpots(c,p,"UP").findings.some(x=>x.code==="DIRECTION_CONFLICT")],
 ["BLIND-02","challenge",false,()=>api.inspectBlindSpots(c,p,"NEUTRAL").findings.some(x=>x.code==="DIRECTION_CONFLICT")],
 ["RISK-01","risk",true,()=>api.reviewGuardian(risk,preview,2).findings.includes("NET_RR_UNAVAILABLE")],
 ["RISK-02","risk",false,()=>api.reviewGuardian(risk,preview,2).tradeAuthorized],
 ["HIST-01","time","READY_PREFIX",()=>api.historicalPrefix(replay,rp,12).status],
 ["HIST-02","time","NONCONTIGUOUS_OR_INVALID",()=>api.historicalPrefix({...replay,result:{...c.result,rows:rows.filter((_,i)=>i!==20)}},rp,5).reason],
 ["HIST-03","time",null,()=>api.copilotReferenceRequest(rp,true)],
 ["EYE-01","time","UNAVAILABLE",()=>api.projectEyeContext(eye,rp,last+1001).status],
 ["EYE-02","coverage",null,()=>api.projectEyeContext(eye,p,last+1001).sections[0].retainedCount],
 ["INBOX-01","coverage","REFRESH_REQUIRED",()=>api.projectSentinelInbox({now_ms:last,monitoring_enabled:true,watches:[]},"BTCUSDT",false,last).status],
 ["INBOX-02","coverage",0,()=>api.projectSentinelInbox({now_ms:last,monitoring_enabled:true,watches:[]},"BTCUSDT",true,last).items.length]
 ];
 const results=tests.map(([id,category,expected,run])=>{try{const observed=run();return {id,category,expected,observed:observed===undefined?"UNDEFINED":observed,status:Object.is(expected,observed)?"PASS":"FAIL"};}catch{return {id,category,expected,observed:"ERROR",status:"FAIL"};}});
 return {version:"copilot-contract-benchmark-v1",fixtureClass:"SYNTHETIC_DEVELOPER_AUTHORED",cases:results,passed:results.filter(x=>x.status==="PASS").length,total:results.length,competitorComparison:"NOT_RUN",independentEvaluation:false,releaseApproved:false};
}
