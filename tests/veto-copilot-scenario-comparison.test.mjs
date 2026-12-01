import {test} from 'node:test';
import assert from 'node:assert/strict';
import {compareScenarioEvidence} from '../src/domain/veto-copilot-scenario-comparison.mjs';
function cases(check){
 const t=1800000000000,source="Hyperliquid/candleSnapshot",ctx={symbol:"BTC",interval:"5m",asOf:t+1,replaying:false,result:{status:"READY",lastCloseTime:t,latestPrice:100},objects:[{id:"L",kind:"support_zone",price:90},{id:"H",kind:"resistance_zone",price:110}].map(o=>({...o,symbol:"BTC",interval:"5m",source,asOf:t+1,confirmedAt:t,state:"ACTIVE"}))};
 const p={status:"READY_LOCAL",source,scope:{anchor_close_ms:t+1,timeframe:"5m",replay:false}};
 const proof={status:"SOURCE_BACKED",evidence:ctx.objects,probability:null,historicalPerformance:null};
 const base={state:"CONDITIONAL",horizonBars:12,probability:null,historicalPerformance:null,evidenceIds:["L","H"],lower:90,upper:110,scheduledReviewAt:t+3600000};
 const s={createdAt:t+1,direction:"ABOVE",confirmation:"TWO_FUTURE_CONSECUTIVE_CLOSES",horizonBars:12,historicalOutcome:null,category:"PRIMARY",state:"CONDITIONAL",trigger:110,invalidation:90,evidenceObjectId:"H",opposingEvidenceObjectId:"L"};
 const records=[{item:{...base,direction:"bullish",scenario:s},proof},{item:{...base,direction:"bearish",scenario:{...s,direction:"BELOW",category:"ALTERNATIVE",trigger:90,invalidation:110,evidenceObjectId:"L",opposingEvidenceObjectId:"H"}},proof},{item:{...base,direction:"neutral",scenario:null},proof}];
 const run=(r=records,c=ctx,x=p)=>compareScenarioEvidence(r,c,x);
 check(run().coverage===3&&run().cases[2].confirmation==="ALL_12_STRICTLY_INSIDE","three scenarios");
 check(run().cases[0].category==="PRIMARY"&&run().cases[0].probability===null,"priority not likelihood");
 check(run().exclusive===false&&run().tradeAuthorized===false,"not mutually exclusive or admission");
 check(run(records,ctx,{...p,source:"Binance/klines"}).status==="UNAVAILABLE","no cross source");
 check(run(records,ctx,{...p,scope:{...p.scope,anchor_close_ms:t}}).status==="UNAVAILABLE","cutoff");
 check(run([records[0],records[0],records[2]]).status==="UNAVAILABLE","duplicate direction");
 check(run([{...records[0],proof:{...proof,status:"UNAVAILABLE"}},...records.slice(1)]).coverage===2,"withhold unverified");
 check(run([{...records[0],item:{...records[0].item,scenario:{...s,invalidation:120}}},...records.slice(1)]).coverage===2,"wrong boundary");
 check(run(records,{...ctx,objects:[...ctx.objects,ctx.objects[0]]}).coverage===0,"ambiguous evidence");
 check(run(records,{...ctx,result:{...ctx.result,latestPrice:110}}).cases[2].status==="UNAVAILABLE","strict neutral range");
 check(run([{...records[0],item:{...records[0].item,probability:0.8}},...records.slice(1)]).coverage===2,"reject invented probability");
 check(Object.isFrozen(run().cases[0].evidence[0]),"immutable");
}
test('COP-018A evidence comparison',()=>cases((ok,l)=>assert.ok(ok,l)));
