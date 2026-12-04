import {test} from 'node:test';
import assert from 'node:assert/strict';
import {projectEyeContext,projectIntelligenceFusion,prepareIntelligenceFusion,isFusionQuestion,answerIntelligenceFusion} from '../src/domain/veto-copilot-eye-context.mjs';
function cases(check){
 const t=1800000000000,p={status:"READY_LOCAL",scope:{replay:false,anchor_close_ms:t-1000}};
 const raw={asOf:t,storage:"PROCESS_MEMORY",decision:"WAIT",authorizesTrade:false,crossDomainJoin:false,world:{asOf:t,capturedAt:t-500,state:"OBSERVED",items:[],predictiveEvidence:false,marketImpactVerified:false},narrative:null,divergence:null};
 const run=(r=raw,x=p,n=t+1)=>projectEyeContext(r,x,n);
 check(run().sections[0].retainedCount===0,"observed zero");
 check(run().sections[0].relation==="AFTER_CHART_CUTOFF","not known at candle");
 check(run().sections[1].retainedCount===null,"absence not zero");
 check(run().historicalJoin===false&&run().causalAttribution===false&&run().tradeAuthorized===false,"no join");
 check(run(raw,{...p,scope:{...p.scope,replay:true}}).reason==="CONTEXT","replay");
 check(run(raw,p,t+120001).reason==="REPORT","stale read");
 check(run({...raw,asOf:t+2000}).reason==="REPORT","future read");
 check(run({...raw,crossDomainJoin:true}).reason==="REPORT","foreign semantics");
 check(run({...raw,world:{...raw.world,capturedAt:t+1}}).sections[0].state==="UNAVAILABLE","future capture");
 check(run({...raw,world:{...raw.world,state:"STALE"}}).sections[0].retainedCount===null,"stale not zero");
 check(run({...raw,world:{...raw.world,marketImpactVerified:true}}).sections[0].state==="UNAVAILABLE","impact claim");
 check(run({...raw,world:{...raw.world,items:[{availableAt:t-500,baselineAt:t-1000}]}}).sections[0].retainedCount===1,"retained item");
 check(run(raw,{...p,scope:{...p.scope,anchor_close_ms:t+2}}).reason==="CONTEXT","future chart cutoff");
 const boundary={...raw,world:{...raw.world,capturedAt:t-900000}};
 check(run(boundary,p,t).sections[0].state==="OBSERVED","capture valid at exact age boundary");
 check(run(boundary,p,t+1).sections[0].state==="STALE"&&run(boundary,p,t+1).sections[0].retainedCount===null,"world expires while report remains readable");
 const narrative={asOf:t,currentAt:t-900000,baselineAt:t-901000,state:"OBSERVED",sampling:"BOUNDED_ADAPTER_OUTPUT",statisticalSignificanceEstablished:false,publicOpinionMeasured:false,marketImpactVerified:false,sources:[]};
 const divergence={asOf:t,snapshotAt:t-900000,state:"OBSERVED",method:"EDITORIAL_SAMPLE_TOTAL_VARIATION",misinformationEstablished:false,independenceEstablished:false,publicOpinionMeasured:false,pairs:[]};
 const all={...boundary,narrative,divergence};
 check(run(all,p,t).sections.every(s=>s.state==="OBSERVED"&&s.retainedCount===0),"fresh empty samples distinguish zero");
 check(run(all,p,t+1).sections.every(s=>s.state==="STALE"&&s.retainedCount===null),"all sections expire independently of report");
 check(run(all,p,t+1).sections.every(s=>s.capturedAt===t-900000),"stale timestamps preserved");
 check(run(all,p,t+120001).reason==="REPORT","report expiry unchanged");
 check(Object.isFrozen(run().sections[0]),"immutable");
}
test('COP-021A current reference clock and coverage',()=>cases((ok,l)=>assert.ok(ok,l)));

test("AC/AA/MA fusion preserves evidence scope and never authorizes a trade",()=>{
 const t=1800000000000,cutoff=t-1000,source="Hyperliquid/candleSnapshot";
 const projection={status:"READY_LOCAL",source,scope:{venue:"hyperliquid",instrument:"BTC",market_type:"perp",timeframe:"1h",replay:false,anchor_close_ms:cutoff}};
 const H=3600000,rows=Array.from({length:65},(_,i)=>({openTime:cutoff-(65-i)*H,closeTime:cutoff-(64-i)*H-1,open:110,high:115,low:i===61?100:105,close:110}));
 const object={id:"a",kind:"support_zone",symbol:"BTC",interval:"1h",source,asOf:cutoff,state:"ACTIVE",side:"support",price:100,endPrice:100,endTime:cutoff-1,band:[100,100],confirmedAt:cutoff-1,candleRefs:rows.map(r=>r.closeTime),anchors:[{index:61,time:rows[61].closeTime,confirmedAt:cutoff-1,price:100}]};
 const context={symbol:"BTC",interval:"1h",asOf:cutoff,replaying:false,objects:[object],result:{status:"READY",lastCloseTime:cutoff-1,rows,direction:"UP"},structure:{status:"READY",latestSwingState:"HH / HL"}};
 const eye={asOf:t,storage:"PROCESS_MEMORY",decision:"WAIT",authorizesTrade:false,crossDomainJoin:false,world:null,narrative:null,divergence:null};
 const run=(c=context,p=projection,e=eye,n=t)=>projectIntelligenceFusion(c,p,e,n);
 const x=run();
 assert.equal(x.ac.objectCount,1);assert.equal(x.aa.direction,null);assert.equal(x.ma.status,"INDEPENDENT_REFERENCE");
 assert.equal(x.independentConfirmation,false);assert.equal(x.causalAttribution,false);assert.equal(x.tradeAuthorized,false);
 assert.equal(x.ma.sections.every(s=>s.state==="UNAVAILABLE"),true);
 assert.equal(run({...context,symbol:"ETH"}).status,"UNAVAILABLE");
 assert.equal(run({...context,asOf:cutoff+1}).status,"UNAVAILABLE");
 assert.equal(run({...context,objects:[object,object]}).ac.objectCount,0);
 assert.equal(run({...context,objects:[{...object,source:"Binance/klines"}]}).ac.rejectedCount,1);
 assert.equal(run({...context,objects:[{...object,candleRefs:[cutoff]}]}).ac.objectCount,0);
 assert.equal(run(context,projection,eye,t+120001).ma,null);
 assert.equal(run({...context,replaying:true},{...projection,scope:{...projection.scope,replay:true}}).ma,null);
 assert.equal(run(context,projection,null).ma,null);
 assert.ok(Object.isFrozen(x.ac.objectKinds));
});

test("native fusion questions report gaps, temporal provenance and never imply a trade",()=>{
 const t=1800000000000,cutoff=t-1000,source="Hyperliquid/candleSnapshot";
 const p={status:"READY_LOCAL",source,scope:{venue:"hyperliquid",instrument:"BTC",market_type:"perp",timeframe:"1h",replay:false,anchor_close_ms:cutoff}};
 const c={symbol:"BTC",interval:"1h",asOf:cutoff,replaying:false,objects:[],result:{status:"READY",lastCloseTime:cutoff-1,rows:[{closeTime:cutoff-1}],direction:"UP"},structure:{status:"READY",latestSwingState:"HH / HL"}};
 const e={asOf:t,storage:"PROCESS_MEMORY",decision:"WAIT",authorizesTrade:false,crossDomainJoin:false,world:{asOf:t,capturedAt:t-500,state:"OBSERVED",items:[],predictiveEvidence:false,marketImpactVerified:false},narrative:null,divergence:null};
 const a=answerIntelligenceFusion(c,p,e,t,false);
 assert.ok(a.conclusion.includes("Partial"));assert.ok(a.evidence.some(s=>s.includes("1/3")));assert.ok(a.evidence.some(s=>s.includes("after chart cutoff")));assert.ok(a.limitations.includes("No LLM"));
 assert.ok(answerIntelligenceFusion(c,p,e,t,true).conclusion.includes("Неполное"));
 assert.ok(answerIntelligenceFusion(c,p,e,t+120001,false).evidence.some(s=>s.includes("No current reference")));
 assert.ok(answerIntelligenceFusion({...c,replaying:true},{...p,scope:{...p.scope,replay:true}},e,t,false).evidence.some(s=>s.includes("excluded in Replay")));
 assert.ok(answerIntelligenceFusion({...c,symbol:"ETH"},p,e,t,false).conclusion.includes("unavailable"));
 assert.equal(projectIntelligenceFusion({...c,result:{...c.result,rows:[{closeTime:cutoff},{closeTime:cutoff-1}]}},p,e,t).status,"UNAVAILABLE");
 assert.equal(projectIntelligenceFusion({...c,result:{...c.result,rows:[{closeTime:cutoff-1},{closeTime:cutoff-1}]}},p,e,t).status,"UNAVAILABLE");
 assert.ok(isFusionQuestion("Explain combined evidence"));assert.ok(isFusionQuestion("Объединённые доказательства"));assert.ok(isFusionQuestion("AC + AA + MA"));assert.equal(isFusionQuestion("Show BOS"),false);
});

test("prepared fusion reads closed rows once across MA clock updates, but explicit Ask revalidates",()=>{
 const t=1800000000000,cutoff=t-1000,source="Hyperliquid/candleSnapshot";
 const p={status:"READY_LOCAL",source,scope:{venue:"hyperliquid",instrument:"BTC",market_type:"perp",timeframe:"1h",replay:false,anchor_close_ms:cutoff}};
 let reads=0;
 const H=3600000,rows=Array.from({length:700},(_,i)=>({openTime:cutoff-(700-i)*H,get closeTime(){reads++;return cutoff-(699-i)*H-1;},open:100+i,close:100+i,high:101+i,low:99+i}));
 const c={symbol:"BTC",interval:"1h",asOf:cutoff,replaying:false,objects:[],result:{status:"READY",lastCloseTime:cutoff-1,rows,direction:"UP"},structure:{status:"READY",latestSwingState:"HH / HL"}};
 const e={asOf:t,storage:"PROCESS_MEMORY",decision:"WAIT",authorizesTrade:false,crossDomainJoin:false,world:{asOf:t,capturedAt:t-900000,state:"OBSERVED",items:[],predictiveEvidence:false,marketImpactVerified:false},narrative:null,divergence:null};
 const project=prepareIntelligenceFusion(c,p);
 const initialReads=reads,first=project(e,t);
 assert.ok(initialReads>=700);
 for(let i=1;i<=120;i++){const x=project(e,t+i*1000);assert.equal(x.ac,first.ac);assert.equal(x.aa,first.aa);}
 assert.equal(reads,initialReads);
 assert.equal(first.ma.sections[0].state,"OBSERVED");
 assert.equal(project(e,t+1).ma.sections[0].state,"STALE");
 assert.equal(project(e,t+120001).ma,null);
 assert.equal(project(e,cutoff-1).status,"UNAVAILABLE");
 assert.equal(project(e,NaN).status,"UNAVAILABLE");
 assert.deepEqual(project(e,t),projectIntelligenceFusion(c,p,e,t));
 assert.ok(reads>initialReads);
 const next={...c,result:{...c.result,direction:"DOWN"}};
 assert.equal(prepareIntelligenceFusion(next,p)(e,t).aa.direction,null);
 assert.equal(first.aa.direction,"UP");
 assert.equal(prepareIntelligenceFusion({...c,symbol:"ETH"},p)(e,t).status,"UNAVAILABLE");
 assert.equal(prepareIntelligenceFusion({...c,replaying:true},{...p,scope:{...p.scope,replay:true}})(e,t).ma,null);
});

test("Fusion projects scoped local activity without claiming independent evidence or liquidity",()=>{
 const cutoff=1800000000000,H=3600000;
 const p={status:"READY_LOCAL",source:"Hyperliquid/candleSnapshot",scope:{venue:"hyperliquid",instrument:"BTC",market_type:"perp",timeframe:"1h",replay:false,anchor_close_ms:cutoff}};
 const rows=Array.from({length:41},(_,i)=>{const close=100*Math.exp(i<=20?i*.001:.02+(i-20)*.002);return {openTime:cutoff-(41-i)*H,closeTime:cutoff-(40-i)*H-1,open:close,high:close+1,low:close-1,close,volume:i===40?200:100};});
 // Analytic fixture: two disjoint constant log-return windows.
 const v={intervalMs:H,lastCloseTime:cutoff-1,windowBars:20,normalizedAtr14Pct:2/rows.at(-1).close*100,realized20Pct:Math.sqrt(20)*.002*100,previousRealized20Pct:Math.sqrt(20)*.001*100,ratio:2,regime:"EXPANDING"};
 const a={intervalMs:H,lastCloseTime:cutoff-1,baselineBars:20,lastBaseVolume:200,priorMeanBaseVolume:100,relativeVolume:2,activity:"ELEVATED"};
 const c={symbol:"BTC",interval:"1h",asOf:cutoff,replaying:false,objects:[],result:{status:"READY",lastCloseTime:cutoff-1,rows,atr14:2,volatility:v,volumeActivity:a,direction:"UP"}};
 const run=(patch={})=>projectIntelligenceFusion({...c,result:{...c.result,...patch}},p,null,cutoff);
 const x=run();
 assert.equal(x.marketActivity.volatility.regime,"EXPANDING");
 assert.equal(x.marketActivity.volume.activity,"ELEVATED");
 assert.equal(x.marketActivity.source,"SHARED_CLOSED_CANDLES");
 assert.equal(x.marketActivity.independentConfirmation,false);
 assert.equal(x.marketActivity.tradeAuthorized,false);
 assert.equal(x.tradeAuthorized,false);
 assert.equal(x.ma,null);
 assert.equal(run({volatility:{...v,intervalMs:H*4}}).marketActivity.volatility,null);
 assert.equal(run({volumeActivity:{...a,lastCloseTime:cutoff}}).marketActivity.volume,null);
 assert.equal(run({volumeActivity:{...a,relativeVolume:3}}).marketActivity.volume,null);
 assert.equal(run({volatility:{...v,regime:"STABLE"}}).marketActivity.volatility,null);
 assert.equal(run({atr14:null}).marketActivity.volatility,null);
 assert.equal(run({atr14:4,volatility:{...v,normalizedAtr14Pct:4/rows.at(-1).close*100}}).marketActivity.volatility,null);
 for(const patch of [{high:0},{low:NaN},{open:200},{high:Infinity},{low:200}]){
  const rejected=run({rows:rows.map((r,i)=>i===1?{...r,...patch}:r)});
  assert.equal(rejected.marketActivity.volatility,null);
  assert.ok(rejected.blindSpots.includes("VOLATILITY_UNAVAILABLE"));
  assert.equal(rejected.marketActivity.volume.activity,"ELEVATED");
 }
 // A true-range shock at the first post-seed bar must persist through the
 // entire prefix; a verifier using only a simple recent mean would miss it.
 const changed=rows.map((r,i)=>i===15?{...r,high:r.close+15}:r);
 const expected=2+(14/14)*Math.pow(13/14,25);
 const accepted=run({rows:changed,atr14:expected,volatility:{...v,normalizedAtr14Pct:expected/rows.at(-1).close*100}});
 assert.equal(accepted.marketActivity.volatility.regime,"EXPANDING");
 assert.equal(run({rows:changed}).marketActivity.volatility,null);
 // A valid earlier gap restarts Wilder; the contiguous suffix is unchanged.
 const prefix={...rows[0],openTime:rows[0].openTime-2*H,closeTime:rows[0].closeTime-2*H};
 assert.equal(run({rows:[prefix,...rows]}).marketActivity.volatility.regime,"EXPANDING");
 const malformedPrefix={...prefix,high:NaN};
 assert.equal(run({rows:[malformedPrefix,...rows]}).marketActivity.volatility,null);

 // Internally consistent receipts still fail if they disagree with source bars.
 assert.equal(run({volatility:{...v,realized20Pct:v.realized20Pct*2,previousRealized20Pct:v.previousRealized20Pct*2}}).marketActivity.volatility,null);
 assert.equal(run({volumeActivity:{...a,priorMeanBaseVolume:50,relativeVolume:4}}).marketActivity.volume,null);
 assert.ok(run({volatility:{...v,realized20Pct:4,previousRealized20Pct:2}}).blindSpots.includes("VOLATILITY_UNAVAILABLE"));
 assert.ok(run({volumeActivity:{...a,priorMeanBaseVolume:50,relativeVolume:4}}).blindSpots.includes("VOLUME_UNAVAILABLE"));
 assert.equal(run({rows:rows.map((r,i)=>i===2?{...r,close:NaN}:r)}).marketActivity.volatility,null);
 assert.equal(run({rows:rows.map((r,i)=>i===25?{...r,volume:-1}:r)}).marketActivity.volume,null);
 assert.equal(run({rows:rows.map(r=>({...r,open:100,high:101,low:99,close:100})),volatility:{...v,normalizedAtr14Pct:2,realized20Pct:0,previousRealized20Pct:0,ratio:null,regime:"FLAT"}}).marketActivity.volatility.regime,"FLAT");
 assert.equal(run({rows:rows.map((r,i)=>({...r,volume:i===40?200:0})),volumeActivity:{...a,priorMeanBaseVolume:0,relativeVolume:null,activity:"FROM_ZERO"}}).marketActivity.volume.activity,"FROM_ZERO");
 assert.equal(run({rows:rows.filter((_,i)=>i!==30)}).marketActivity,null);
 assert.equal(run({volatility:undefined,volumeActivity:undefined}).marketActivity,null);
 assert.ok(Object.isFrozen(x.marketActivity.volatility));
 assert.ok(Object.isFrozen(x.marketActivity.volume));
 const en=answerIntelligenceFusion(c,p,null,cutoff,false);
 assert.ok(en.evidence.some(s=>s.includes("RVOL 20")));
 assert.ok(en.evidence.some(s=>s.includes("not order-book liquidity")));
 const ru=answerIntelligenceFusion(c,p,null,cutoff,true);
 assert.ok(ru.evidence.some(s=>s.includes("Негодовая RV 20")));
 const replay=projectIntelligenceFusion({...c,replaying:true},{...p,scope:{...p.scope,replay:true}},null,cutoff+H);
 assert.equal(replay.ma,null);
 assert.deepEqual(replay.marketActivity,x.marketActivity);
});

test("Blind spots distinguish opposing evidence from unavailable evidence and recheck signed volume",()=>{
 const cutoff=1800000000000,H=3600000,p={status:"READY_LOCAL",source:"Hyperliquid/candleSnapshot",scope:{venue:"hyperliquid",instrument:"BTC",market_type:"perp",timeframe:"1h",replay:false,anchor_close_ms:cutoff}};
 let close=100;
 const rows=Array.from({length:21},(_,i)=>{if(i)close+=i%2?2:-1;return {openTime:cutoff-(21-i)*H,closeTime:cutoff-(20-i)*H-1,close,volume:i%2?1:8}});
 const v={windowBars:20,intervalMs:H,lastCloseTime:cutoff-1,priceChangePct:10,signedVolumeShare:-70/90,state:"OPPOSED"};
 const c={symbol:"BTC",interval:"1h",asOf:cutoff,replaying:false,objects:[],result:{status:"READY",lastCloseTime:cutoff-1,rows,direction:"UP",priceVolume:v},structure:{status:"READY",latestSwingState:"LH / LL"}};
 const run=(patch={},structure=c.structure)=>projectIntelligenceFusion({...c,structure,result:{...c.result,...patch}},p,null,cutoff);
 const x=run();
 assert.equal(x.priceVolume.state,"OPPOSED");
 assert.ok(x.blindSpots.includes("PRICE_VOLUME_OPPOSITION"));
 assert.equal(x.blindSpots.includes("DIRECTION_STRUCTURE_CONFLICT"),false);
 assert.ok(x.blindSpots.includes("DIRECTION_UNAVAILABLE"));
 assert.ok(x.blindSpots.includes("STRUCTURE_UNAVAILABLE"));
 assert.ok(x.blindSpots.includes("VOLATILITY_UNAVAILABLE"));
 assert.ok(x.blindSpots.includes("NO_CHART_OBJECTS"));
 assert.equal(x.tradeAuthorized,false);
 assert.ok(Object.isFrozen(x.blindSpots));
 for(const patch of [{state:"ALIGNED"},{signedVolumeShare:0},{priceChangePct:0},{intervalMs:H*4},{lastCloseTime:cutoff}]){
  const invalid=run({priceVolume:{...v,...patch}});
  assert.equal(invalid.priceVolume,null);
  assert.ok(invalid.blindSpots.includes("PRICE_VOLUME_UNAVAILABLE"));
  assert.equal(invalid.blindSpots.includes("PRICE_VOLUME_OPPOSITION"),false);
 }
 assert.equal(run({rows:rows.filter((_,i)=>i!==5)}).priceVolume,null);
 assert.equal(run({rows:rows.map((r,i)=>i===5?{...r,volume:-1}:r)}).priceVolume,null);
 assert.equal(run({direction:"RANGE"}).blindSpots.includes("DIRECTION_STRUCTURE_CONFLICT"),false);
 assert.equal(run({}, {status:"READY",latestSwingState:"HH / LL"}).blindSpots.includes("DIRECTION_STRUCTURE_CONFLICT"),false);
 const empty=run({rows:rows.map(r=>({...r,volume:0})),priceVolume:{...v,signedVolumeShare:null,state:"NO_VOLUME"}});
 assert.ok(empty.blindSpots.includes("NO_TRADED_VOLUME"));
 assert.equal(empty.blindSpots.includes("PRICE_VOLUME_OPPOSITION"),false);
 assert.ok(answerIntelligenceFusion(c,p,null,cutoff,true).evidence.some(s=>s.includes("Слепая зона: Цена")));
 assert.ok(answerIntelligenceFusion(c,p,null,cutoff,false).evidence.some(s=>s.includes("Blind spot: Direction unavailable")));
});

test("Fusion binds provider identity before admitting objects and local analytics",()=>{
 const t=1800000000000,source="Hyperliquid/candleSnapshot";
 const p={status:"READY_LOCAL",source,scope:{venue:"hyperliquid",instrument:"BTC",base:"BTC",quote:"USD",market_type:"perp",timeframe:"1h",replay:false,anchor_close_ms:t}};
 const c={symbol:"BTC",interval:"1h",asOf:t,replaying:false,objects:[],result:{status:"READY",lastCloseTime:t-1,rows:[{closeTime:t-1}],direction:"UP"}};
 const run=(patch={},projection=p,context=c)=>projectIntelligenceFusion(context,{...projection,scope:{...projection.scope,...patch}},null,t);
 assert.equal(run().status,"LOCAL_REFERENCE");
 for(const patch of [{venue:"binance_us"},{market_type:"spot"},{base:"ETH"},{quote:"USDT"},{instrument:"DOGE"},{replay:undefined},{timeframe:"6h"}])
  assert.equal(run(patch).status,"UNAVAILABLE");
 assert.equal(run({}, {...p,source:"Binance/klines"}).status,"UNAVAILABLE");
 assert.equal(run({}, {...p,source:undefined}).status,"UNAVAILABLE");
 const bp={...p,source:"Binance/klines",scope:{...p.scope,venue:"binance",market_type:"spot",instrument:"BTCUSDT",quote:"USDT"}};
 const bc={...c,symbol:"BINANCE:SPOT:BTCUSDT"};
 assert.equal(run({},bp,bc).status,"LOCAL_REFERENCE");
 assert.equal(run({market_type:"unknown"},bp,bc).status,"UNAVAILABLE");
 assert.equal(run({market_type:"perp"},bp,bc).status,"UNAVAILABLE");
 assert.equal(run({},bp,c).status,"UNAVAILABLE");
});

test("AC geometry admission rejects fabricated pivots, levels, trendlines and break crossings",()=>{
 const cutoff=1800000000000,H=3600000,source="Hyperliquid/candleSnapshot";
 const p={status:"READY_LOCAL",source,scope:{venue:"hyperliquid",instrument:"BTC",market_type:"perp",timeframe:"1h",replay:false,anchor_close_ms:cutoff}};
 const rows=Array.from({length:70},(_,i)=>({openTime:cutoff-(70-i)*H,closeTime:cutoff-(69-i)*H-1,open:110,close:i===69?135:110,high:i===53?125:i===61?130:i===69?136:115,low:i===55?90:i===63?94:100}));
 const anchor=(i,field)=>({index:i,time:rows[i].closeTime,confirmedAt:rows[i+3].closeTime,price:rows[i][field]});
 const a=anchor(55,"low"),b=anchor(63,"low"),h=anchor(61,"high"),endTime=rows.at(-1).closeTime;
 const base={id:"a",symbol:"BTC",interval:"1h",source,asOf:cutoff,endTime,candleRefs:rows.map(r=>r.closeTime)};
 const zone={...base,kind:"support_zone",side:"support",state:"ACTIVE",anchors:[a,b],confirmedAt:b.confirmedAt,price:92,endPrice:92,band:[90,94]};
 const atrAt=(bars,i)=>i<14?bars[i].close*.003:Math.max(bars.slice(i-13,i+1).reduce((sum,r,j)=>{const previous=bars[i-14+j].close;return sum+Math.max(r.high-r.low,Math.abs(r.high-previous),Math.abs(r.low-previous));},0)/14,bars[i].close*.00005);
 const anchorAtr=atrAt(rows,66);
 const line={...base,kind:"trendline",side:"support",state:"ACTIVE",anchors:[a,b],confirmedAt:b.confirmedAt,price:97,endPrice:97,parameters:{slopePerBar:.5,anchorAtr,breachTolerance:anchorAtr*.12}};
 const swing={...base,kind:"swing",side:"resistance",state:"CONFIRMED",label:"HH",anchors:[h],confirmedAt:h.confirmedAt,price:130,endPrice:130};
 const fib={...base,kind:"fibonacci",side:"neutral",state:"ACTIVE",anchors:[h,b],confirmedAt:b.confirmedAt,price:94,endPrice:94};
 const event={...base,kind:"structure_event",side:"support",state:"CONFIRMED",label:"BOS_UP",anchors:[h,{index:69,time:endTime,confirmedAt:endTime,price:135}],confirmedAt:endTime,price:135,endPrice:135,parameters:{breakTolerance:atrAt(rows,69)*.12}};
 const run=(object,sourceRows=rows)=>projectIntelligenceFusion({symbol:"BTC",interval:"1h",asOf:cutoff,replaying:false,objects:[object],result:{status:"READY",lastCloseTime:cutoff-1,rows:sourceRows}},p,null,cutoff);
 for(const object of [zone,line,swing,fib,event])assert.equal(run(object).ac.objectCount,1);
 // Individually valid pivots are not sufficient: the whole canonical group
 // and latest alternating pair must match the producer's selection.
 assert.equal(run({...zone,anchors:[a],confirmedAt:a.confirmedAt,price:90,endPrice:90,band:[90,90]}).ac.objectCount,0);
 assert.equal(run({...zone,anchors:[b],price:94,endPrice:94,band:[94,94]}).ac.objectCount,0);
 assert.equal(run({...fib,anchors:[a,h],confirmedAt:h.confirmedAt,price:130,endPrice:130}).ac.objectCount,0);
 assert.equal(run({...zone,endTime:rows[68].closeTime}).ac.objectCount,0);
 assert.equal(run({...fib,endTime:rows[68].closeTime}).ac.objectCount,0);

 for(const object of [{...zone,price:93,endPrice:93},{...zone,band:[89,94]},{...zone,anchors:[a,{...b,price:93}]},{...zone,candleRefs:zone.candleRefs.filter(t=>t!==rows[52].closeTime)},{...zone,anchors:[a,{...b,confirmedAt:rows[65].closeTime}]},{...zone,anchors:[a,{...b,index:62}]},{...line,price:98,endPrice:98},{...line,parameters:{slopePerBar:1}},{...swing,price:129},{...fib,anchors:[a,b],confirmedAt:b.confirmedAt,price:94,endPrice:94},{...event,parameters:{breakTolerance:2}},{...event,state:"CONFIRMED",label:"SHIFT? UP"},{...event,anchors:[h,{...event.anchors[1],price:132}]}]){
  const x=run(object);assert.equal(x.ac.objectCount,0);assert.equal(x.ac.rejectedCount,1);assert.ok(x.blindSpots.includes("REJECTED_OBJECTS"));
 }
 assert.equal(run(zone,rows.map((r,i)=>i===54?{...r,low:90}:r)).ac.objectCount,0);
 assert.equal(run(zone,rows.map((r,i)=>i===54?{...r,openTime:r.openTime-1}:r)).ac.objectCount,0);
 assert.equal(run(event,rows.map((r,i)=>i===68?{...r,open:135,close:135,high:136}:r)).ac.objectCount,0);
 assert.equal(run({...event,state:"CANDIDATE",label:"SHIFT? UP"}).ac.objectCount,0);
 // A fabricated threshold that still permits the crossing is not admitted.
 assert.equal(run({...event,parameters:{breakTolerance:1}}).ac.objectCount,0);
 assert.equal(run({...line,parameters:{...line.parameters,anchorAtr:anchorAtr+1}}).ac.objectCount,0);
 assert.equal(run({...line,state:"BROKEN"}).ac.objectCount,0);
 const changed=rows.map((r,i)=>i===67||i===68?{...r,open:85,close:85,low:84}:r);
 const shift={...event,state:"CANDIDATE",label:"SHIFT? UP",parameters:{breakTolerance:atrAt(changed,69)*.12}};
 assert.equal(run(shift,changed).ac.objectCount,1);
 assert.equal(run({...shift,state:"CONFIRMED",label:"BOS_UP"},changed).ac.objectCount,0);
 const brokenLine={...line,state:"BROKEN",endTime:changed[68].closeTime,price:96.5,endPrice:96.5};
 assert.equal(run(brokenLine,changed).ac.objectCount,1);
 assert.equal(run(line,changed).ac.objectCount,0);
 assert.equal(run({...brokenLine,endTime:changed[67].closeTime,price:96,endPrice:96},changed).ac.objectCount,0);
});

test("AA reconstructs market direction and swing state rather than trusting supplied labels",()=>{
 const cutoff=1800000000000,H=3600000,source="Hyperliquid/candleSnapshot";
 const p={status:"READY_LOCAL",source,scope:{venue:"hyperliquid",instrument:"BTC",market_type:"perp",timeframe:"1h",replay:false,anchor_close_ms:cutoff}};
 const bars=(n,make)=>Array.from({length:n},(_,i)=>({openTime:cutoff-(n-i)*H,closeTime:cutoff-(n-i-1)*H-1,...make(i)}));
 const run=(rows,direction,swingState,objects=[])=>projectIntelligenceFusion({symbol:"BTC",interval:"1h",asOf:cutoff,replaying:false,objects,result:{status:"READY",lastCloseTime:cutoff-1,rows,direction},structure:{status:"READY",latestSwingState:swingState}},p,null,cutoff);
 for(const [direction,slope] of [["UP",1],["DOWN",-1],["RANGE",0]]){
  const rows=bars(70,i=>{const close=150+i*slope;return {open:close,close,high:close+1,low:close-1};});
  assert.equal(run(rows,direction,"UNAVAILABLE").aa.direction,direction);
  for(const falseDirection of ["UP","DOWN","RANGE"].filter(d=>d!==direction))assert.equal(run(rows,falseDirection,"UNAVAILABLE").aa.direction,null);
  assert.equal(run(rows,direction,"HH / HL").aa.swingState,null);
  assert.equal(run(rows.slice(-59),direction,"UNAVAILABLE").aa.direction,null);
  assert.equal(run(rows.map((r,i)=>i===20?{...r,low:NaN}:r),direction,"UNAVAILABLE").aa.direction,null);
  assert.equal(run(rows.filter((_,i)=>i!==20),direction,"UNAVAILABLE").aa.direction,null);
 }
 const rows=bars(65,i=>{const close=i<45?100:100+(i-44);return {open:close,close,high:i===8?150:i===24?140:125,low:i===12?70:i===28?60:90};});
 const verified=run(rows,"UP","LH / LL");
 assert.equal(verified.aa.direction,"UP");assert.equal(verified.aa.swingState,"LH / LL");
 assert.ok(verified.blindSpots.includes("DIRECTION_STRUCTURE_CONFLICT"));
 assert.equal(verified.quality.state,"CONFLICT");
 assert.ok(verified.quality.conflicts.includes("DIRECTION_STRUCTURE_CONFLICT"));
 assert.equal(run(rows,"UP","HH / HL").aa.swingState,null);
 assert.equal(run(rows,"RANGE","LH / LL").blindSpots.includes("DIRECTION_STRUCTURE_CONFLICT"),false);
 assert.equal(run(rows,"UP",undefined).aa.swingState,null);
 assert.equal(run(rows.slice(-10),"UP",undefined).aa.swingState,null);
 const pivot={index:24,time:rows[24].closeTime,confirmedAt:rows[27].closeTime,price:140};
 const swing={id:"swing",symbol:"BTC",interval:"1h",source,asOf:cutoff,kind:"swing",side:"resistance",state:"CONFIRMED",label:"LH",price:140,endPrice:140,endTime:cutoff-1,confirmedAt:pivot.confirmedAt,anchors:[pivot],candleRefs:rows.slice(21,28).map(r=>r.closeTime)};
 assert.equal(run(rows,"UP","LH / LL",[swing]).ac.objectCount,1);
 assert.equal(run(rows,"UP","LH / LL",[{...swing,label:"HH"}]).ac.objectCount,0);
});

test("AC completeness distinguishes missing, duplicated and genuinely empty evidence",()=>{
 const cutoff=1800000000000,H=3600000,source="Hyperliquid/candleSnapshot";
 const p={status:"READY_LOCAL",source,scope:{venue:"hyperliquid",instrument:"BTC",market_type:"perp",timeframe:"1h",replay:false,anchor_close_ms:cutoff}};
 const rows=Array.from({length:65},(_,i)=>({openTime:cutoff-(65-i)*H,closeTime:cutoff-(64-i)*H-1,open:110,high:115,low:i===61?100:105,close:110}));
 const a={index:61,time:rows[61].closeTime,confirmedAt:cutoff-1,price:100};
 const base={symbol:"BTC",interval:"1h",source,asOf:cutoff,state:"ACTIVE",side:"support",price:100,endPrice:100,endTime:cutoff-1,confirmedAt:cutoff-1,candleRefs:rows.slice(-7).map(r=>r.closeTime),anchors:[a]};
 const zone={...base,id:"zone",kind:"support_zone",band:[100,100]};
 const swing={...base,id:"swing",kind:"swing",state:"CONFIRMED",label:"EL",band:null};
 const run=(objects,sourceRows=rows)=>projectIntelligenceFusion({symbol:"BTC",interval:"1h",asOf:cutoff,replaying:false,objects,result:{status:"READY",lastCloseTime:cutoff-1,rows:sourceRows,direction:"RANGE"},structure:{status:"READY",latestSwingState:"EL"}},p,null,cutoff);
 const full=run([zone,swing]);
 assert.equal(full.ac.coverage,"COMPLETE");assert.equal(full.ac.expectedCount,2);assert.equal(full.ac.missingCount,0);assert.equal(full.ac.objectCount,2);
 const partial=run([zone]);assert.equal(partial.ac.coverage,"INCOMPLETE");assert.equal(partial.ac.missingCount,1);assert.ok(partial.blindSpots.includes("MISSING_CHART_EVIDENCE"));
 const duplicate=run([zone,{...zone,id:"alias"},swing]);assert.equal(duplicate.ac.objectCount,1);assert.equal(duplicate.ac.duplicateCount,2);assert.equal(duplicate.ac.rejectedCount,2);assert.equal(duplicate.ac.missingCount,1);assert.ok(duplicate.blindSpots.includes("DUPLICATE_OBJECT_EVIDENCE"));
 const invalid=run([zone,{...swing,label:"HL"}]);assert.equal(invalid.ac.objectCount,1);assert.equal(invalid.ac.missingCount,1);
 const absent=run([]);assert.equal(absent.ac.missingCount,2);assert.equal(absent.ac.coverage,"INCOMPLETE");
 const flat=run([],rows.map(r=>({...r,low:105})));assert.equal(flat.ac.coverage,"COMPLETE");assert.equal(flat.ac.expectedCount,0);assert.equal(flat.ac.missingCount,0);
 const short=run([],rows.slice(-59));assert.equal(short.ac.coverage,"UNAVAILABLE");assert.equal(short.ac.expectedCount,null);assert.equal(short.ac.missingCount,null);assert.ok(short.blindSpots.includes("CHART_COVERAGE_UNAVAILABLE"));
 assert.equal(run([zone,swing],rows.filter((_,i)=>i!==20)).ac.coverage,"UNAVAILABLE");
});

test("Fusion quality remains diagnostic and expires independently of source reconstruction",()=>{
 const cutoff=1800000000000,H=3600000,source="Hyperliquid/candleSnapshot";
 const p={status:"READY_LOCAL",source,scope:{venue:"hyperliquid",instrument:"BTC",market_type:"perp",timeframe:"1h",replay:false,anchor_close_ms:cutoff}};
 const rows=Array.from({length:65},(_,i)=>({openTime:cutoff-(65-i)*H,closeTime:cutoff-(64-i)*H-1,open:110,high:115,low:i===61?100:105,close:110,volume:100}));
 const a={index:61,time:rows[61].closeTime,confirmedAt:cutoff-1,price:100};
 const base={symbol:"BTC",interval:"1h",source,asOf:cutoff,state:"ACTIVE",side:"support",price:100,endPrice:100,endTime:cutoff-1,confirmedAt:cutoff-1,candleRefs:rows.slice(-7).map(r=>r.closeTime),anchors:[a]};
 const zone={...base,id:"zone",kind:"support_zone",band:[100,100]};
 const swing={...base,id:"swing",kind:"swing",state:"CONFIRMED",label:"EL",band:null};
 const atr=10+5/14*Math.pow(13/14,3);
 const common={intervalMs:H,lastCloseTime:cutoff-1,windowBars:20};
 const result={status:"READY",lastCloseTime:cutoff-1,rows,direction:"RANGE",atr14:atr,
 volatility:{...common,normalizedAtr14Pct:atr/110*100,realized20Pct:0,previousRealized20Pct:0,ratio:null,regime:"FLAT"},
 volumeActivity:{intervalMs:H,lastCloseTime:cutoff-1,baselineBars:20,lastBaseVolume:100,priorMeanBaseVolume:100,relativeVolume:1,activity:"TYPICAL"},
 priceVolume:{...common,priceChangePct:0,signedVolumeShare:0,state:"NEUTRAL"}};
 const c={symbol:"BTC",interval:"1h",asOf:cutoff,replaying:false,objects:[zone,swing],result,structure:{status:"READY",latestSwingState:"EL"}};
 const e={asOf:cutoff+1,storage:"PROCESS_MEMORY",decision:"WAIT",authorizesTrade:false,crossDomainJoin:false,
 world:{asOf:cutoff+1,capturedAt:cutoff+1,state:"OBSERVED",items:[],predictiveEvidence:false,marketImpactVerified:false},
 narrative:{asOf:cutoff+1,currentAt:cutoff,baselineAt:cutoff-100,state:"OBSERVED",sources:[],sampling:"BOUNDED_ADAPTER_OUTPUT",statisticalSignificanceEstablished:false,publicOpinionMeasured:false,marketImpactVerified:false},
 divergence:{asOf:cutoff+1,snapshotAt:cutoff,state:"OBSERVED",pairs:[],method:"EDITORIAL_SAMPLE_TOTAL_VARIATION",misinformationEstablished:false,independenceEstablished:false,publicOpinionMeasured:false}};
 const ready=prepareIntelligenceFusion(c,p);
 const q=ready(e,cutoff+1).quality;
 assert.equal(q.state,"REFERENCE_READY");assert.equal(q.localComplete,true);assert.equal(q.referenceComplete,true);assert.equal(q.referencesAfterCutoff,1);assert.equal(q.tradeAuthorized,false);assert.equal(q.independentDirectionalConfirmation,false);
 assert.equal(ready(null,cutoff).quality.state,"PARTIAL");
 assert.equal(ready(e,cutoff+120002).quality.referenceComplete,false);
 assert.equal(ready(null,cutoff+2*H+89999).quality.chartFreshness,"CURRENT");
 assert.equal(ready(null,cutoff+2*H+90000).quality.state,"STALE");
 assert.equal(projectIntelligenceFusion({...c,objects:[zone]},p,e,cutoff+1).quality.state,"PARTIAL");
 assert.equal(projectIntelligenceFusion({...c,result:{...result,volatility:null}},p,e,cutoff+1).quality.localComplete,false);
 const historical=projectIntelligenceFusion({...c,replaying:true},{...p,scope:{...p.scope,replay:true}},e,cutoff+10*H);
 assert.equal(historical.quality.state,"HISTORICAL");assert.equal(historical.ma,null);
 assert.ok(answerIntelligenceFusion(c,p,null,cutoff+2*H+90000,false).conclusion.includes("stale"));
 assert.ok(Object.isFrozen(q)&&Object.isFrozen(q.conflicts));
});

test("Prepared evidence retains immutable source identity and rejects an invalid observation clock",()=>{
 const cutoff=1800000000000,source="Binance/klines";
 const p={status:"READY_LOCAL",source,sliceKey:"local-revision-1",scope:{venue:"binance",instrument:"BTCUSDT",market_type:"spot",timeframe:"1h",replay:false,anchor_close_ms:cutoff}};
 const c={symbol:"BINANCE:SPOT:BTCUSDT",interval:"1h",asOf:cutoff,replaying:false,objects:[],result:{status:"READY",lastCloseTime:cutoff-1,rows:[{closeTime:cutoff-1}]}};
 const prepared=prepareIntelligenceFusion(c,p),first=prepared(null,cutoff);
 assert.equal(first.provenance.source,source);assert.equal(first.provenance.symbol,c.symbol);
 assert.equal(first.provenance.marketType,"spot");assert.equal(first.provenance.closedBars,1);
 assert.equal(first.provenance.firstCloseTime,cutoff-1);assert.equal(first.provenance.lastCloseTime,cutoff-1);
 assert.equal(first.provenance.revision,"local-revision-1");assert.equal(first.provenance.revisionAuthenticated,false);
 assert.ok(Object.isFrozen(first.provenance));assert.ok(answerIntelligenceFusion(c,p,null,cutoff,false).evidence.some(line=>line.includes("Binance/klines")));
 p.scope.instrument="ETHUSDT";p.sliceKey="other";
 assert.equal(prepared(null,cutoff+1000).provenance,first.provenance);
 assert.equal(prepared(null,4102444800001).status,"UNAVAILABLE");
 assert.equal(prepared(null,cutoff-1).status,"UNAVAILABLE");
});
