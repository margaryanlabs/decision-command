import {test} from "node:test";
import {reviewCondition,mobileResearchNotice,preparePortfolioStress} from "../src/domain/veto-sentinel-observer-bridge.mjs";
function checks(){
 const t=1796464800000,session={actorKey:"fixture-a",sessionEpoch:"session-a"},scope={instrumentId:"EQ",venue:"fixture",marketType:"spot",quoteCurrency:"USD"};
 const rule={...session,scope,ruleId:"r",ruleVersion:"1",component:"LCX",metric:"spreadBps",unit:"BPS",direction:"ABOVE",threshold:10,createdAt:t,expiresAt:t+60000,maxAgeMs:5000,intervalMs:1000,origin:"EXPLICIT_USER_RESEARCH_CONDITION"};
 const obs=(i,value)=>({scope,component:"LCX",metric:"spreadBps",unit:"BPS",state:"OBSERVED_FEATURES",score:null,tradeAuthorized:false,evidenceId:String(i).repeat(64),modelVersion:"v1",observedAt:t+i*1000,availableAt:t+i*1000+1,value,coverage:"PARTIAL"});
 const run=(prev,o,r=rule,s=session,now=o.observedAt+2)=>reviewCondition(r,prev,o,s,now);
 const base=run(null,obs(1,5)),hit=run(base,obs(2,15)),repeat=run(hit,obs(3,20)),clear=run(repeat,obs(4,9)),again=run(clear,obs(5,11));
 const mobile=(n=hit.notice,s=session,now=t+2002)=>mobileResearchNotice(n,s,now,5000);
 const ledger={base:"USD",asOf:"2026-12-04",missingMarks:0,cash:200,netAssetValue:1000,positions:[{id:"EQ",markDate:"2026-12-04",marketValue:800}]};
 const scenario={kind:"EXPLICIT_HYPOTHETICAL_SHOCK",valuationDate:ledger.asOf,shocks:[{instrumentId:"EQ",shockPct:-20}]};
 const stress=(l=ledger,s=scenario,o=session)=>preparePortfolioStress(l,s,session,o);
 const bad=x=>x.state==="UNAVAILABLE";
 const cases=[
 ["baseline no alert",base.state==="BASELINE"&&base.notice===null],
 ["baseline already met no alert",run(null,obs(1,15)).notice===null],
 ["cross",hit.notice?.kind==="SENTINEL_RESEARCH_CONDITION"],
 ["no severity",hit.notice.calibratedRisk===false&&hit.notice.tradeAuthorized===false],
 ["no repeat",repeat.notice===null],
 ["rearmed",again.notice!==null],
 ["duplicate no notice",run(hit,obs(2,15)).notice===null],
 ["correction",bad(run(hit,obs(2,16)))],
 ["gap",bad(run(base,obs(3,15)))],
 ["session isolation",bad(run(base,obs(2,15),rule,{...session,sessionEpoch:"other"}))],
 ["scope mismatch",bad(run(base,{...obs(2,15),scope:{...scope,instrumentId:"other"}}))],
 ["policy change",bad(run(base,obs(2,15),{...rule,threshold:12}))],
 ["model change",bad(run(base,{...obs(2,15),modelVersion:"v2"}))],
 ["expiry",bad(run(base,obs(2,15),rule,session,rule.expiresAt))],
 ["stale",bad(run(base,obs(2,15),rule,session,t+10000))],
 ["future",bad(run(base,{...obs(2,15),availableAt:t+3000}))],
 ["not queued",mobile()?.delivery==="NOT_QUEUED"],
 ["mobile id omits actor/session",!mobile().id.includes(session.actorKey)&&!mobile().id.includes(session.sessionEpoch)],
 ["forged prior state",bad(run({...base,met:true},obs(2,15)))],
 ["forged prior value range",bad(run({...base,value:10001,met:true},obs(2,15)))],
 ["prior clock missing",bad(run({...base,availableAt:undefined},obs(2,15)))],
 ["prior admitted after new observation receipt",bad(run({...base,availableAt:t+2002},obs(2,15)))],
 ["same observation different admission clock",bad(run(hit,{...obs(2,15),availableAt:t+2002}))],
 ["mobile rejects forged id",mobile({...hit.notice,id:"other"})===null],
 ["mobile rejects foreign rule version",mobile({...hit.notice,ruleVersion:"2"})===null],
 ["mobile preserves revision-specific notice id",mobile().id===hit.notice.id],
 ["mobile strips actor fields",!("actorKey" in mobile())&&!("sessionEpoch" in mobile())],
 ["no cross account",mobile(hit.notice,{...session,actorKey:"other"})===null],
 ["expired mobile",mobile(hit.notice,session,rule.expiresAt)===null],
 ["mobile no fake delivery",mobile({...hit.notice,delivery:"DELIVERED"})===null],
 ["mobile no false condition",mobile({...hit.notice,value:1})===null],
 ["stress input",stress().state==="WHAT_IF_INPUT"],
 ["cash retained",stress().positions[1].instrumentId==="CASH:USD"&&stress().positions[1].shockPct===0],
 ["no forecast",stress().forecast===false&&!stress().remoteAllowed],
 ["missing mark",bad(stress({...ledger,missingMarks:1}))],
 ["missing shock",bad(stress(ledger,{...scenario,shocks:[]}))],
 ["wrong account portfolio",bad(stress(ledger,scenario,{...session,actorKey:"other"}))],
 ["wrong currency",bad(stress({...ledger,base:"EUR"}))],
 ["NAV mismatch",bad(stress({...ledger,netAssetValue:999}))],
 ["wrong valuation date",bad(stress(ledger,{...scenario,valuationDate:"2026-12-05"}))]
 ];
 for(const [n,ok] of cases)if(!ok)throw Error(n);
 return cases.length;
}
test("sentinel research condition, mobile notice and portfolio handoff",()=>{checks();});
