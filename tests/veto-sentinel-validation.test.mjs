import {test} from "node:test";
import {evaluateWarnings} from "../src/domain/veto-sentinel-validation.mjs";
function checks(){
 const h=2000,step=1000,start=20000,end=30000,cut=40000,hash="a".repeat(64);
 const p={scopeId:"fixture",labelDefinitionId:"crisis-v1",labelDefinitionDigest:hash,modelId:"model",modelDigest:hash,universeReceiptId:"universe",datasetId:"fixture",freezeReceiptId:"freeze",datasetKind:"SYNTHETIC",trainStart:1000,trainEnd:4000,validationStart:8000,validationEnd:12000,frozenAt:14000,holdoutStart:start,holdoutEnd:end,intervalMs:step,horizonMs:h};
 const rec=(id,at)=>({sourceId:"fixture",recordId:id,revision:"1",evidenceId:id,rightsReceiptId:"rights",contentSha256:Array.from(id).map(c=>c.charCodeAt(0).toString(16).padStart(2,"0")).join("").padEnd(64,"0"),researchRights:true,observedAt:at,publishedAt:at+1,acquiredAt:at+2,admittedAt:at+3});
 const event=(id,onsetAt)=>({eventId:id,onsetAt,scopeId:p.scopeId,labelDefinitionId:p.labelDefinitionId,receipt:rec(id,onsetAt)});
 const events=[event("a",24000),event("b",28000),event("c",32000)];
 const arc={scopeId:p.scopeId,datasetId:p.datasetId,labelDefinitionId:p.labelDefinitionId,labelDefinitionDigest:hash,startAt:start,endAt:end+h,labelCoverage:"COMPLETE_FOR_DECLARED_DEFINITION",receipt:rec("labels",end+h),eventEvidenceIds:events.map(e=>e.receipt.evidenceId),events};
 const decisions=Array.from({length:11},(_,i)=>{const at=start+i*step;return {at,scopeId:p.scopeId,modelId:p.modelId,modelDigest:hash,decisionId:"d"+i,state:[22000,23000,25000,30000].includes(at)?"ALERT":"QUIET",featureCutoff:at,featureReceipts:[rec("f"+i,at-3)]}});
 const run=(d=decisions,a=arc,policy=p,c=cut)=>evaluateWarnings(policy,d,a,c),v=run(),bad=x=>x.state==="INSUFFICIENT_DATA";
 const patch=(xs,i,fn)=>xs.map((x,j)=>i===j?fn(x):x);
 const t=[
 ["research only",v.state==="RESEARCH_EVALUATION"&&!v.validated&&!v.tradeAuthorized],
 ["slot confusion",v.slotMetrics.tp===3&&v.slotMetrics.fp===1&&v.slotMetrics.fn===2&&v.slotMetrics.tn===5],
 ["precision",v.slotMetrics.precision===.75],
 ["recall available",v.slotMetrics.recallOnAvailableSlots===.6],
 ["baseline",v.baselineAlwaysQuietOnSameAvailableSlots.fn===5&&v.baselineAlwaysQuietOnSameAvailableSlots.tn===6],
 ["event eligible excludes tail",v.eventMetrics.eligible===2],
 ["event detected missed",v.eventMetrics.detected===1&&v.eventMetrics.missed===1],
 ["lead time",v.eventMetrics.medianLeadTimeMs===2000],
 ["coverage",v.monitoringCoverage===1],
 ["missing slot",bad(run(decisions.slice(1)))],
 ["future feature",bad(run(patch(decisions,0,x=>({...x,featureReceipts:[rec("future",x.at)]}))))],
 ["unknown publication",bad(run(patch(decisions,0,x=>({...x,featureReceipts:[{...x.featureReceipts[0],publishedAt:null}]}))))],
 ["post decision cutoff",bad(run(patch(decisions,0,x=>({...x,featureCutoff:x.at+1}))))],
 ["unavailable is unknown",run(patch(decisions,6,x=>({...x,state:"UNAVAILABLE",featureCutoff:null,featureReceipts:[]}))).eventMetrics.unknown===1],
 ["coverage reduced",run(patch(decisions,6,x=>({...x,state:"UNAVAILABLE",featureCutoff:null,featureReceipts:[]}))).monitoringCoverage===10/11],
 ["future label tail",bad(run(decisions,arc,p,end+h-1))],
 ["incomplete coverage",bad(run(decisions,{...arc,labelCoverage:"PARTIAL"}))],
 ["label manifest missing",bad(run(decisions,{...arc,eventEvidenceIds:["a","b","z"]}))],
 ["overlap",bad(run(decisions,{...arc,events:[events[0],event("b",25000),events[2]]}))],
 ["freeze after holdout",bad(run(decisions,arc,{...p,frozenAt:start+1}))],
 ["train overlap embargo",bad(run(decisions,arc,{...p,trainEnd:7000}))],
 ["label mismatch",bad(run(decisions,{...arc,labelDefinitionDigest:"b".repeat(64)}))],
 ["model mismatch",bad(run(patch(decisions,0,x=>({...x,modelDigest:"b".repeat(64)}))))],
 ["duplicate decisions",bad(run(patch(decisions,1,x=>({...x,decisionId:decisions[0].decisionId}))))],
 ["right at cutoff accepted",v.state==="RESEARCH_EVALUATION"],
 ["zero event denominator",run(decisions,{...arc,events:[],eventEvidenceIds:[]}).eventMetrics.recallOnKnownEvents===null],
 ["no positive prediction",run(decisions.map(x=>({...x,state:"QUIET"}))).slotMetrics.precision===null],
 ["observed alert runs",v.alertRunMetrics.runs===3&&v.alertRunMetrics.matchedRuns===2&&v.alertRunMetrics.falseRuns===1],
 ["false run fraction",v.alertRunMetrics.falseRunFractionOnClassifiedRuns===1/3],
 ["unknown boundary without match",run(patch(decisions,6,x=>({...x,state:"UNAVAILABLE",featureCutoff:null,featureReceipts:[]}))).alertRunMetrics.unknownBoundaryRuns===1],
 ["outcome id excluded",run(patch(decisions,7,x=>({...x,featureReceipts:[{...rec("alias",x.at-3),evidenceId:events[0].receipt.evidenceId}]}))).reason==="OUTCOME_EVIDENCE_IN_FEATURES"],
 ["outcome record excluded across revision",run(patch(decisions,7,x=>({...x,featureReceipts:[{...rec("alias",x.at-3),recordId:events[0].receipt.recordId,revision:"2"}]}))).reason==="OUTCOME_EVIDENCE_IN_FEATURES"],
 ["outcome digest alias excluded",run(patch(decisions,7,x=>({...x,featureReceipts:[{...rec("alias",x.at-3),contentSha256:events[0].receipt.contentSha256}]}))).reason==="OUTCOME_EVIDENCE_IN_FEATURES"],
 ["manifest excluded",run(patch(decisions,7,x=>({...x,featureReceipts:[{...rec("alias",x.at-3),recordId:arc.receipt.recordId}]}))).reason==="OUTCOME_EVIDENCE_IN_FEATURES"],
 ["no calibration",v.statisticalCalibration===null]
 ];
 for(const [n,ok] of t)if(!ok)throw Error(n);
 return t.length;
}
test("point-in-time warning evaluation",()=>{checks();});
