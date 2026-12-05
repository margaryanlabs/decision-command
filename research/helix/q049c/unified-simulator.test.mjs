import assert from "node:assert/strict";
import {pathToFileURL} from "node:url";
import {resolve} from "node:path";
import {simulateTick,settleFixtureFunding} from "./unified-simulator.mjs";
const {helixRiskReference}=await import(pathToFileURL(resolve(process.argv[2])).href);
const H=3600000,D=24*H,M=60000,t=Date.UTC(2026,11,5),now=t+M,scope="BINANCE_USDM:BTCUSDT",a="a".repeat(64),b="b".repeat(64);
function fixture(sign,original=true){
 const candle=(openTime,c)=>({openTime,open:c,high:c+.05,low:c-.05,close:c,volume:100});
 const daily=Array.from({length:201},(_,i)=>candle(t-(201-i)*D,original?100+sign*i*.1:100));
 const fourHour=Array.from({length:60},(_,i)=>candle(t-(60-i)*4*H,100+sign*i*.3));
 const p=fourHour.at(-1).close;
 const quote={scope,at:now,sourceAt:now,bid:p*.9999,ask:p*1.0001,bidDepthUsd:100000,askDepthUsd:100000};
 const frame={symbol:"BTC",instrument:"PERPETUAL",observedAt:now,asOf:now,daily,fourHour,book:{observedAt:now,bid:quote.bid,ask:quote.ask,depthUsd:200000},costs:{feeBpsPerSide:7,adverseSlippageBpsPerSide:3,fundingStressProxyBps:1},equityUsd:500000};
 const rows=Array.from({length:65},(_,i)=>{const c=p-sign*(64-i)*.3;return {scope,t:t-(66-i)*H,availableAt:t-(64-i)*H,o:c,h:c+.05,l:c-.05,c};});
 const crisisInput={scope,samples:rows.map((r,i)=>({scope,at:r.t+H,availableAt:r.availableAt,close:r.c,oiBase:200+i})),funding:[{scope,at:t-6*H,availableAt:t-5*H,rate:.0001}]};
 const run={runId:"research_run_001",ownerId:"research_owner_001",symbol:"BTC",status:"RUNNING",initialUsd:10000,balanceUsd:10000,highWaterUsd:10000,dayStartEquityUsd:10000,dayUtc:Math.floor(now/D),sequence:0,lastTickAt:t,lastEntryEvidenceAt:0,lastFundingAt:0,open:null,source:"BINANCE_USDM_CAPTURED_BOOK"};
 const control={scope,ownerId:run.ownerId,runId:run.runId,sequence:0,observedAt:now,killSwitch:false,liveDisabled:true};
 const s={instrumentId:"BTCUSDT",venue:"binance",marketType:"perpetual",quoteCurrency:"USDT",contractSpecId:"linear-v1"};
 const context={...s,actorKey:run.ownerId,sessionEpoch:run.runId,strategyVersion:"HELIX_RESEARCH_V1",executionMode:"SHADOW"};
 const report={kind:"SENTINEL_RESEARCH_REFERENCE",actorKey:context.actorKey,sessionEpoch:context.sessionEpoch,strategyVersion:context.strategyVersion,scope:s,tradeAuthorized:false,score:null,probability:null,calibratedRisk:false,publicEvidenceOnly:true,observedAt:now-1000,availableAt:now-100,modelVersion:"fixture",coverage:"PARTIAL",evidenceIds:[a]};
 const core={schema:"helix-core-clock-check-v1",status:"CORE_CLOCKS_CHECKED",mode:"VERIFIED_PUBLICATION_CLOCKS",coreCommit:"a640a6d10fc9099665e8e04a6d3caec1814ecbe0",cutoff:now,scope:s,actorKey:context.actorKey,sessionEpoch:context.sessionEpoch,strategyVersion:context.strategyVersion,authenticated:false,tradeAuthorized:false,records:[{evidenceId:a,contentSha256:b,observedAt:now-1000,publishedAt:now-900,acquiredAt:now-800,admittedAt:now-100}]};
 return {classification:"HYPOTHETICAL_RESEARCH_TICK",scope,sourceAuthenticated:false,actualBook:false,now,frame,quote,run,control,rows,crisisInput,context,report,core};
}

const U=1000000,risk={riskPerTradePct:.2,dailyStopPct:1,peakDrawdownPct:5,grossExposurePct:20,maximumHoldingHours:48,maxSpreadBps:12,minimumBookDepthUsd:100000,direction:"BOTH"};
const initial=f=>({classification:"SYNTHETIC_SINGLE_RUN_STATE",run:f.run,budget:{ownerId:f.run.ownerId,revision:0,entriesEnabled:true,maxPositions:1,maxAllocated:2500*U,maxRisk:25*U,reservations:[]},fundingObservedAt:0});
const request=(s,f,extra={})=>({expectedSequence:s.run.sequence,expectedRevision:s.budget.revision,observation:{...f,control:{...f.control,sequence:s.run.sequence}},fundingCoverage:{kind:"SYNTHETIC_FIXTURE_NO_UNMODELED_SETTLEMENT",from:s.run.lastTickAt,through:f.now},decisionId:"fixture_decision_001",risk,...extra});
const go=(s,f,extra={})=>simulateTick(s,request(s,f,extra),helixRiskReference);
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7);
function shift(x,dt){
 if(typeof x==="number"&&x>=1e12&&x<4102444800000)return x+dt;
 if(Array.isArray(x))return x.map(v=>shift(v,dt));
 if(x&&typeof x==="object")return Object.fromEntries(Object.entries(x).map(([k,v])=>[k,shift(v,dt)]));
 return x;
}
function nextHour(f,dx){
 const n=shift(f,H),last=f.rows.at(-1),p=last.c+dx;
 const row={scope,t:last.t+H,availableAt:last.availableAt+H,o:p,h:p+.05,l:p-.05,c:p};
 const quote={...n.quote,bid:f.quote.bid+dx,ask:f.quote.ask+dx};
 return {...n,quote,frame:{...n.frame,daily:f.frame.daily,fourHour:f.frame.fourHour,book:{...n.frame.book,bid:quote.bid,ask:quote.ask}},rows:[...f.rows,row],crisisInput:{...f.crisisInput,samples:[...f.crisisInput.samples,{scope,at:row.t+H,availableAt:row.availableAt,close:p,oiBase:f.crisisInput.samples.at(-1).oiBase+1}]}};
}
for(const [sign,side] of [[1,"LONG"],[-1,"SHORT"]]){
 for(const original of [true,false]){
  const f=fixture(sign,original),s=initial(f),before=JSON.stringify(s),o=go(s,f);
  assert.equal(o.reason,"MODELED_OPEN");
  assert.equal(o.action,"OPEN");
  assert.equal(o.plan.proposal.kind,original?"ORIGINAL_REVIEW":"ADAPTIVE_REVIEW");
  assert.equal(o.next.run.open.side,side);
  assert.equal(o.next.run.sequence,1);
  assert.equal(o.next.budget.revision,1);
  assert.equal(o.next.budget.reservations.length,1);
  assert.ok(o.next.budget.reservations[0].risk<=25*U);
  assert.ok(o.next.budget.reservations[0].allocated<=2000*U);
  assert.ok(o.equity<o.next.run.balanceUsd);
  assert.equal(o.executionDecision,"WAIT");
  assert.equal(o.actualFill,false);
  assert.equal(o.paperAuthorized,false);
  assert.equal(o.liveAuthorized,false);
  assert.equal(o.databaseCommitted,false);
  assert.equal(JSON.stringify(s),before);
  assert.equal(simulateTick(o.next,request(s,f),helixRiskReference).reason,"CAS_CONFLICT");
  const ftime=f.now+M;
  const fr={classification:"SYNTHETIC_FUNDING_FIXTURE",scope,sourceAuthenticated:false,expectedSequence:1,expectedRevision:1,event:{eventId:"fixture_funding_"+ftime,settledAt:ftime,observedAt:ftime,markPrice:o.next.run.open.entry,fundingRate:.0001}};
  const funded=settleFixtureFunding(o.next,fr);
  assert.equal(funded.action,"FUNDING");
  assert.equal(funded.next.run.sequence,2);
  assert.equal(funded.next.budget.revision,1);
  near(funded.cashflowUsd,-sign*fr.event.markPrice*o.next.run.open.quantity*.0001);
  near(funded.next.run.balanceUsd-o.next.run.balanceUsd,funded.cashflowUsd);
  assert.equal(settleFixtureFunding(funded.next,fr).reason,"CAS_CONFLICT");
  assert.equal(settleFixtureFunding(funded.next,{...fr,expectedSequence:2}).reason,"FUNDING_FIXTURE_VETO");
  const next=nextHour(f,sign*.3);
  const stop=go(funded.next,next);
  assert.equal(stop.action,"STOP_AMEND");
  assert.ok(side==="LONG"?stop.next.run.open.stop>o.next.run.open.stop:stop.next.run.open.stop<o.next.run.open.stop);
  assert.deepEqual(stop.next.budget.reservations,o.next.budget.reservations);
  assert.equal(stop.next.budget.revision,2);
  assert.equal(stop.next.run.sequence,3);
  const gap=shift(next,M);gap.quote={...gap.quote,bid:side==="LONG"?stop.next.run.open.stop-1:stop.next.run.open.stop+1,ask:side==="LONG"?stop.next.run.open.stop-.98:stop.next.run.open.stop+1.02};gap.control.killSwitch=true;gap.core=null;
  const thin={...gap,quote:{...gap.quote,[side==="LONG"?"bidDepthUsd":"askDepthUsd"]:1}};
  const blocked=go(stop.next,thin);
  assert.equal(blocked.reason,"PROTECTIVE_EXIT_UNFILLABLE_DEPTH");
  assert.equal(blocked.next,null);
  assert.equal(blocked.modeledFill,null);
  const closed=go(stop.next,gap);
  assert.equal(closed.reason,"MODELED_PROTECTIVE_CLOSE");
  assert.equal(closed.action,"CLOSE");
  assert.equal(closed.next.run.open,null);
  assert.equal(closed.next.budget.reservations.length,0);
  assert.equal(closed.next.budget.revision,3);
  near(closed.next.run.balanceUsd-10000,closed.modeledFill.netPnlUsd);
 }
}
const f=fixture(1),s=initial(f);
assert.equal(go(s,{...f,actualBook:true}).reason,"OBSERVATION_VETO");
assert.equal(go(s,{...f,quote:null}).reason,"BOOK_UNAVAILABLE");
assert.equal(go(s,f,{fundingCoverage:null}).reason,"FUNDING_FIXTURE_COVERAGE_VETO");
assert.equal(go(s,f,{risk:null}).reason,"RISK_MANDATE_VETO");
assert.equal(go(s,f,{risk:{...risk,direction:"SHORT_ONLY"}}).reason,"OWNER_DIRECTION_FILTER");
assert.equal(go(s,{...f,control:{...f.control,killSwitch:true}}).reason,"KILL_SWITCH_ACTIVE");
assert.equal(go(s,{...f,core:null}).reason,"FUSION_UNAVAILABLE");
assert.equal(go({...s,budget:{...s.budget,maxRisk:1*U}},f).reason,"PORTFOLIO_BUDGET_VETO");
assert.equal(go({...s,budget:{...s.budget,entriesEnabled:false}},f).reason,"ENTRIES_DISABLED");
assert.equal(go(s,f,{expectedRevision:1}).reason,"CAS_CONFLICT");
assert.equal(go(s,f,{decisionId:"bad"}).reason,"DECISION_ID_VETO");
assert.equal(go({...s,budget:{...s.budget,ownerId:"foreign_owner_001"}},f).reason,"STATE_OR_RESERVATION_VETO");
assert.equal(go(s,{...f,quote:{...f.quote,scope:"OTHER"}}).reason,"BOOK_UNAVAILABLE");
assert.equal(go(s,{...f,run:{...f.run,balanceUsd:1e8}}).next.run.initialUsd,10000);
