import {test} from "node:test";
import {runNativeSpotQA} from "../services/veto_sentinel/native-spot-runner.mjs";
test("manual QA runner bounds process, output and evidence scope",()=>{
 const end=1796464800000,now=end+3000;
 const identity={sourceId:"binance_us_spot_klines",instrumentId:"BINANCE_US:SPOT:BTCUSDT",venue:"binance_us",quoteCurrency:"USDT",observationKind:"AGGRESSOR_FLOW_WINDOW",evidenceId:"a".repeat(64)};
 const receipt={...identity,profile:"CRYPTO_SPOT",assetClass:"crypto",marketType:"spot",identityConfirmed:true,session:"24x7",calendar:"24x7",contractSpecId:"BINANCE_US_SPOT_BTCUSDT",revision:"b".repeat(40),rightsReceiptId:"fixture",rawDataHash:"c".repeat(64),coverage:"PARTIAL",rights:{research:true},eventAt:end,observedAt:end+200,availableAt:end+1000};
 const envelope={schema:"sentinel-native-spot-flow-v1",receipt,feature:{...identity,unit:"QUOTE_NOTIONAL",method:"OBSERVED_AGGRESSOR_SIDE",start:end-3600000,end,buy:600,sell:400},artifactId:"d".repeat(64),sourcePublicationAt:null,availabilityMode:"LOCAL_ADMISSION_ONLY",availabilityBasis:"INDEX_FINISHED_AT_NOT_COMMIT_VISIBILITY",rightsValidUntil:now+1000,commercialReady:false,tradeAuthorized:false};
 const env={VETO_SENTINEL_SPOT_QA_ENABLED:"true",VETO_MARKET_BRIEF_SOURCE_APPROVED:"true"};
 const ok={status:0,stdout:JSON.stringify(envelope)},bad=x=>x.state==="INSUFFICIENT_DATA";
 let calls=0,invocation;
 const spawn=(...args)=>{calls++;invocation=args;return ok};
 const run=(options={},symbol="BTCUSDT",period=end)=>runNativeSpotQA(symbol,period,{env,clock:()=>now,spawn,...options});
 const v=run();
 const initial=calls;
 const cases=[
 ["PDI",v.state==="OBSERVED_FEATURES"&&v.metrics.aggressorImbalance===.2],
 ["QA only",v.runtimeAdmission==="QA_ONLY"&&!v.tradeAuthorized&&!v.commercialReady],
 ["fixed command",invocation[0]==="python3"&&invocation[1].join(" ")==="-m veto_research.sentinel_spot_archive_cli BTCUSDT "+end],
 ["bounded process",invocation[2].shell===false&&invocation[2].timeout===25000&&invocation[2].killSignal==="SIGKILL"&&invocation[2].maxBuffer===65536],
 ["default disabled",bad(run({env:{}}))],
 ["source gate",bad(run({env:{...env,VETO_MARKET_BRIEF_SOURCE_APPROVED:"false"}}))],
 ["wrong symbol",bad(run({},"BTCUSDT;other"))],
 ["wrong period",bad(run({},"BTCUSDT",end+1))],
 ["stale request",bad(run({},"BTCUSDT",end-10800000))],
 ["no process on bad request",calls===initial],
 ["missing archive diagnostic",run({spawn:()=>({status:4,stdout:"",stderr:"private error"})}).reason==="NO_COMPLETED_OBSERVATION"],
 ["missing rights diagnostic",run({spawn:()=>({status:5,stdout:"",stderr:"private error"})}).reason==="RIGHTS_NOT_ADMITTED"],
 ["process error takes precedence",run({spawn:()=>({status:4,error:new Error("private error")})}).reason==="PRODUCER_UNAVAILABLE"],
 ["failed child",bad(run({spawn:()=>({status:3,stdout:"",stderr:"private error"})}))],
 ["timeout",bad(run({spawn:()=>({error:new Error("timeout")})}))],
 ["throw",bad(run({spawn:()=>{throw Error("secret")}}))],
 ["invalid JSON",bad(run({spawn:()=>({status:0,stdout:"broken"})}))],
 ["oversize",bad(run({spawn:()=>({status:0,stdout:"x".repeat(65537)})}))],
 ["different period",bad(run({spawn:()=>({status:0,stdout:JSON.stringify({...envelope,receipt:{...receipt,eventAt:end-3600000}})})}))],
 ["expired rights",bad(run({spawn:()=>({status:0,stdout:JSON.stringify({...envelope,rightsValidUntil:now})})}))],
 ["clock rollback",bad(run({clock:(()=>{let n=0;return ()=>n++?now-1:now})()}))],
 ["deadline",bad(run({clock:(()=>{let n=0;return ()=>n++?now+25001:now})()}))]
 ];
 for(const [n,pass] of cases)if(!pass)throw Error(n);
});
