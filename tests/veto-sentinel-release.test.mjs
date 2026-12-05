import {test} from "node:test";
import {gates,helixRiskReference,releaseReadiness} from "../src/domain/veto-sentinel-release.mjs";
function checks(){
 const now=1796464800000,scope={instrumentId:"BTC",venue:"fixture",marketType:"perpetual",quoteCurrency:"USD",contractSpecId:"linear"};
 const c={...scope,actorKey:"fixture-a",sessionEpoch:"epoch",strategyVersion:"v1",executionMode:"PAPER"};
 const r={kind:"SENTINEL_RESEARCH_REFERENCE",actorKey:c.actorKey,sessionEpoch:c.sessionEpoch,strategyVersion:c.strategyVersion,scope,tradeAuthorized:false,score:null,probability:null,calibratedRisk:false,publicEvidenceOnly:true,eventAt:now-1500,rightsValidUntil:now+100,observedAt:now-1000,availableAt:now-500,modelVersion:"v1",coverage:"PARTIAL",evidenceIds:["a".repeat(64)]};
 const h=(report=r,ctx=c)=>helixRiskReference(ctx,report,now,5000);
 const candidate={commitSha:"a".repeat(40),baseSha:"b".repeat(40),manifestDigest:"c".repeat(64),releaseId:"fixture"};
 const all=gates.map((gate,i)=>({...candidate,gate,receiptId:"r"+i,artifactDigest:"d".repeat(64),issuedAt:now-100,expiresAt:now+100,result:"PASS",verifierId:"fixture",kind:gate==="OWNER_ACCEPTANCE"?"OWNER_REVIEW":["INDEPENDENT_HOLDOUT","CALIBRATION_AND_MODEL_REVIEW","SECURITY_AND_PRIVACY","SOURCE_RIGHTS_AND_RAW_VERIFICATION"].includes(gate)?"INDEPENDENT_REVIEW":"INTEGRATED_QA"}));
 const run=(rows=all,release=candidate,t=now)=>releaseReadiness(release,rows,t);
 const patch=(i,delta)=>all.map((r,j)=>i===j?{...r,...delta}:r);
 const t=[
 ["read-only reference",h().reference!==null&&h().state==="WAIT"],
 ["no execution",h().executionAdmission==="NOT_REQUESTED"&&!h().tradeAuthorized&&h().executionPolicyUnchanged],
 ["private fields stripped",!("actorKey" in h().reference)],
 ["cross actor",h({...r,actorKey:"other"}).reference===null],
 ["cross session",h({...r,sessionEpoch:"other"}).reference===null],
 ["wrong instrument",h({...r,scope:{...scope,instrumentId:"ETH"}}).reference===null],
 ["wrong quote",h({...r,scope:{...scope,quoteCurrency:"USDT"}}).reference===null],
 ["strategy change",h(r,{...c,strategyVersion:"v2"}).reference===null],
 ["live mode unavailable",h(r,{...c,executionMode:"LIVE"}).reference===null],
 ["source event freshness",h({...r,eventAt:now-6000}).reference===null],
 ["event clock missing",h({...r,eventAt:undefined}).reference===null],
 ["event after acquisition",h({...r,eventAt:now-999}).reference===null],
 ["expired research rights",h({...r,rightsValidUntil:now}).reference===null],
 ["missing rights expiry",h({...r,rightsValidUntil:undefined}).reference===null],
 ["source clocks retained",h().reference.eventAt===r.eventAt&&h().reference.rightsValidUntil===r.rightsValidUntil],
 ["stale",h({...r,observedAt:now-6000}).reference===null],
 ["future",h({...r,availableAt:now+1}).reference===null],
 ["score refused",h({...r,score:0}).reference===null],
 ["duplicate evidence",h({...r,evidenceIds:[r.evidenceIds[0],r.evidenceIds[0]]}).reference===null],
 ["no evidence",h({...r,evidenceIds:[]}).reference===null],
 ["gate count",gates.length===17],
 ["complete asserted still hold",run().asserted===17&&run().state==="HOLD"&&!run().commercialReady&&!run().deployAuthorized],
 ["empty",run([]).asserted===0],
 ["missing",run(all.slice(1)).diagnostics[0].status==="MISSING"],
 ["wrong commit",run(patch(0,{commitSha:"e".repeat(40)})).reason==="INVALID_OR_FOREIGN_GATE_RECEIPT"],
 ["wrong manifest",run(patch(0,{manifestDigest:"e".repeat(64)})).reason==="INVALID_OR_FOREIGN_GATE_RECEIPT"],
 ["stale receipt",run(all,candidate,now+100).diagnostics[0].status==="STALE"],
 ["synthetic",run(patch(0,{kind:"SYNTHETIC"})).diagnostics[0].status==="SYNTHETIC_ONLY"],
 ["owner wrong kind",run(patch(16,{kind:"INTEGRATED_QA"})).diagnostics[16].status==="WRONG_REVIEW_KIND"],
 ["independent wrong kind",run(patch(4,{kind:"INTEGRATED_QA"})).diagnostics[4].status==="WRONG_REVIEW_KIND"],
 ["failed",run(patch(0,{result:"FAIL"})).diagnostics[0].status==="FAIL"],
 ["duplicate gate",run([...all.slice(1),all[1]]).reason==="INVALID_OR_FOREIGN_GATE_RECEIPT"],
 ["future receipt",run(patch(0,{issuedAt:now+1})).reason==="INVALID_OR_FOREIGN_GATE_RECEIPT"]
 ];
 for(const [n,v] of t)if(!v)throw Error(n);
 return t.length;
}
test("HELIX read-only reference and commercial hold",()=>{checks();});
