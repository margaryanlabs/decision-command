import assert from "node:assert/strict";
import {pathToFileURL} from "node:url";
import {resolve} from "node:path";
import {createLifecycle,appendLifecycle,recoverLifecycle} from "./lifecycle-journal.mjs";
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

const clone=x=>JSON.parse(JSON.stringify(x));
for(const [sign,side] of [[1,"LONG"],[-1,"SHORT"]]){
 for(const original of [true,false]){
  const f=fixture(sign,original),s=initial(f),g=createLifecycle(s,risk);
  assert.equal(g.reason,"OFFLINE_GENESIS");
  let j=g.journal,archive=[];
  const anchor=j.anchor;
  const tick=(x,n,extra={})=>({requestId:"fixture_request_"+n,kind:"TICK",ownerId:s.run.ownerId,runId:s.run.runId,request:request(j.head.state.simulation,x,extra)});
  const append=c=>appendLifecycle(j,archive,c,anchor,j.head.hash,helixRiskReference);
  function record(c,action){
   const x=append(c);
   assert.equal(x.reason,"HYPOTHETICAL_ATOMIC_APPEND");
   assert.equal(x.summary.action,action);
   assert.equal(x.databaseCommitted,false);
   assert.equal(x.paperAuthorized,false);
   assert.equal(x.liveAuthorized,false);
   assert.equal(x.actualFill,false);
   j=x.journal;archive.push(x.archivedCommand);return x;
  }
  const first=tick(f,"001"),opened=record(first,"OPEN");
  assert.equal(j.head.state.simulation.run.open.side,side);
  assert.equal(j.head.state.simulation.budget.reservations.length,1);
  const reserve=clone(j.head.state.simulation.budget.reservations);
  assert.equal(append(first).reason,"EXACT_DUPLICATE");
  assert.equal(append(first).eventHash,opened.eventHash);
  assert.equal(append({...first,request:{...first.request,decisionId:"different_decision"}}).reason,"REQUEST_ID_CONFLICT");
  const at=f.now+M;
  const funding={requestId:"fixture_request_002",kind:"FUNDING",ownerId:s.run.ownerId,runId:s.run.runId,request:{classification:"SYNTHETIC_FUNDING_FIXTURE",scope,sourceAuthenticated:false,expectedSequence:1,expectedRevision:1,event:{eventId:"fixture_funding_"+at,settledAt:at,observedAt:at,markPrice:j.head.state.simulation.run.open.entry,fundingRate:.0001}}};
  record(funding,"FUNDING");
  assert.deepEqual(j.head.state.simulation.budget.reservations,reserve);
  const n=nextHour(f,sign*.3);
  record(tick(n,"003"),"STOP_AMEND");
  assert.deepEqual(j.head.state.simulation.budget.reservations,reserve);
  const gap=shift(n,M),stop=j.head.state.simulation.run.open.stop;
  gap.quote={...gap.quote,bid:side==="LONG"?stop-1:stop+1,ask:side==="LONG"?stop-.98:stop+1.02,[side==="LONG"?"bidDepthUsd":"askDepthUsd"]:1};
  const priorTick=j.head.state.simulation.run.lastTickAt;
  record(tick(gap,"004"),"LATCH_HALT");
  assert.equal(j.head.state.simulation.run.status,"RISK_HALTED");
  assert.equal(j.head.state.halt.reason,"PROTECTIVE_EXIT_UNFILLABLE_DEPTH");
  assert.equal(j.head.state.simulation.run.lastTickAt,priorTick);
  assert.deepEqual(j.head.state.simulation.budget.reservations,reserve);
  assert.equal(j.events.at(-1).summary.modeledFill,null);
  const saved=clone(j),savedArchive=clone(archive);
  assert.equal(recoverLifecycle(saved,savedArchive,anchor,j.head.hash,helixRiskReference).reason,"STRUCTURAL_RECOVERY_ONLY");
  const recover=shift(n,2*M);
  recover.control.killSwitch=true;recover.core=null;
  record(tick(recover,"005"),"CLOSE");
  assert.equal(j.head.state.simulation.run.status,"RISK_HALTED");
  assert.equal(j.head.state.simulation.run.open,null);
  assert.equal(j.head.state.simulation.budget.reservations.length,0);
  assert.equal(j.head.state.halt.reason,"PROTECTIVE_EXIT_UNFILLABLE_DEPTH");
  assert.ok(Math.abs(j.head.state.simulation.run.balanceUsd-10000-j.events.at(-1).summary.modeledFill.netPnlUsd)<1e-7);
  const later=shift(n,3*M);
  record(tick(later,"006"),"MARK");
  assert.equal(j.head.state.simulation.run.open,null);
  assert.equal(j.head.state.simulation.run.status,"RISK_HALTED");
  assert.equal(append(first).reason,"EXACT_DUPLICATE");
  const verified=recoverLifecycle(clone(j),clone(archive),anchor,j.head.hash,helixRiskReference);
  assert.equal(verified.reason,"STRUCTURAL_RECOVERY_ONLY");
  assert.equal(verified.checked,6);
  assert.deepEqual(verified.journal,j);
  assert.equal(recoverLifecycle(saved,savedArchive,anchor,j.head.hash,helixRiskReference).reason,"EXPECTED_HEAD_MISMATCH");
  assert.equal(recoverLifecycle(j,archive.slice(1),anchor,j.head.hash,helixRiskReference).reason,"ANCHOR_OR_ARCHIVE_VETO");
  const tampered=clone(archive);tampered[0].request.observation.rows[0].c+=1;
  assert.equal(recoverLifecycle(j,tampered,anchor,j.head.hash,helixRiskReference).reason,"COMMAND_HASH_MISMATCH");
  const bad=clone(j);bad.events[3].stateAfter.halt=null;
  assert.equal(recoverLifecycle(bad,archive,anchor,j.head.hash,helixRiskReference).reason,"EVENT_MISMATCH");
  const head=clone(j);head.head.state.simulation.run.status="RUNNING";
  assert.equal(recoverLifecycle(head,archive,anchor,j.head.hash,helixRiskReference).reason,"RUN_HEAD_MISMATCH");
  assert.equal(append(tick(shift(n,4*M),"007",{risk:{...risk,dailyStopPct:1.5}})).reason,"TICK_SCOPE_OR_MANDATE_VETO");
  assert.equal(append({...tick(shift(n,4*M),"007"),ownerId:"foreign_owner_001"}).reason,"COMMAND_OR_CAS_VETO");
  assert.equal(append(tick(later,"007")).reason,"COMMAND_CLOCK_VETO");
 }
}
const f=fixture(1),s=initial(f);
assert.equal(createLifecycle({...s,run:{...s.run,sequence:1}},risk).reason,"GENESIS_VETO");
assert.equal(createLifecycle(s,{...risk,grossExposurePct:100}).reason,"GENESIS_VETO");
