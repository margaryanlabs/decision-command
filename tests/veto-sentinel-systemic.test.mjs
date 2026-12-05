import {test} from "node:test";
import {categories,components,sriStates,classifyTechnologyEvent,systemicReadiness} from "../src/domain/veto-sentinel-systemic.mjs";
function checks(){
 const cutoff=1000000;
 const req={eventId:"event",claimId:"claim",subjectId:"protocol",category:"CRYPTOGRAPHIC_VULNERABILITY"};
 const receipt=(id,at=900000)=>({evidenceId:id,sourceId:"source-"+id,revisionId:"r1",rightsReceiptId:"rights",rawDataHash:"a".repeat(64),publishedAt:at,observedAt:at+1,availableAt:at+2,rights:{research:true}});
 const row=(id,assertion="CONFIRMATION",extra={})=>({...req,issuerId:id,lineageId:"lineage",revision:1,issuerType:"PROTOCOL_MAINTAINER",authorityScopeConfirmed:true,assertion,eventAt:800000,receipt:receipt(id),...extra});
 const a=row("a"),run=(rows=[a],r=req,c=cutoff)=>classifyTechnologyEvent(r,rows,c);
 const revision={...a,revision:2,assertion:"RETRACTION",receipt:{...a.receipt,evidenceId:"a2",revisionId:"r2",publishedAt:950000,observedAt:950001,availableAt:950002}};
 const third={...revision,revision:3,receipt:{...revision.receipt,evidenceId:"a3",revisionId:"r3",publishedAt:970000,observedAt:970001,availableAt:970002}};
 const duplicateOld={...a,receipt:{...a.receipt,evidenceId:"a-duplicate",revisionId:"r1-other"}};
 const policy={scopeId:"asset:fixture",policyId:"fixture-policy",requiredComponents:[{component:"LCX",maxAgeMs:200000,featureVersion:"v1"},{component:"MCI",maxAgeMs:200000,featureVersion:"v1"}]};
 const metrics={LCX:[{name:"spreadBps",unit:"BPS",value:5},{name:"nearTouchBidQuote",unit:"QUOTE_NOTIONAL",value:300},{name:"nearTouchAskQuote",unit:"QUOTE_NOTIONAL",value:100},{name:"depthImbalance",unit:"RATIO",value:.5},{name:"depthBandBps",unit:"BPS",value:50}],MCI:[{name:"correlation",unit:"RATIO",value:.5},{name:"correlationChange",unit:"RATIO",value:.1},{name:"jointDownFrequency",unit:"RATIO",value:.2}]};
 const feature=(component,extra={})=>({component,scopeId:policy.scopeId,featureVersion:"v1",featureAt:850000,receipt:receipt(component),status:"OBSERVED_FEATURES",sourceCoverage:"PARTIAL",inputEvidenceIds:["input-"+component],values:metrics[component]??[{name:"fixture",unit:"BPS",value:5}],...extra});
 const f=feature("LCX"),g=feature("MCI"),s=(rows=[f,g],p=policy,c=cutoff)=>systemicReadiness(p,rows,c);
 const t=[
 ["nine technology categories",categories.length===9],
 ["eight risk components",components.length===8],
 ["six required risk states",sriStates.length===6],
 ["primary report",run().classification==="VERIFIED_EVENT"],
 ["no reaction claim",run().marketReaction===null&&run().causalClaim===false&&run().score===null],
 ["secondary report",run([row("a","CONFIRMATION",{issuerType:"SECONDARY_REPORT"})]).classification==="UNCONFIRMED_CLAIM"],
 ["scope not authenticated",run([row("a","CONFIRMATION",{authorityScopeConfirmed:false})]).classification==="UNCONFIRMED_CLAIM"],
 ["official warning",run([row("a","WARNING")]).classification==="CREDIBLE_WARNING"],
 ["reviewed research warning",run([row("a","WARNING",{issuerType:"RESEARCH_PUBLICATION",researchReviewConfirmed:true})]).classification==="CREDIBLE_WARNING"],
 ["unreviewed research warning",run([row("a","WARNING",{issuerType:"RESEARCH_PUBLICATION"})]).classification==="UNCONFIRMED_CLAIM"],
 ["hypothesis",run([row("a","HYPOTHESIS")]).classification==="RESEARCH_HYPOTHESIS"],
 ["unknown event time",run([row("a","CONFIRMATION",{eventAt:null})]).classification==="UNCONFIRMED_CLAIM"],
 ["future event clock",run([row("a","CONFIRMATION",{eventAt:910000})]).state==="INSUFFICIENT_DATA"],
 ["retraction",run([a,revision]).reason==="RETRACTED_OR_DENIED"],
 ["order independence",run([revision,a]).reason==="RETRACTED_OR_DENIED"],
 ["hidden duplicate old revision",run([third,a,duplicateOld]).reason==="AMBIGUOUS_REVISION"],
 ["duplicate old revision alternate order",run([duplicateOld,third,a]).reason==="AMBIGUOUS_REVISION"],
 ["reused revision id",run([a,{...revision,receipt:{...revision.receipt,revisionId:"r1"}}]).reason==="AMBIGUOUS_REVISION"],
 ["publication order across old revisions",run([third,a,{...revision,receipt:{...revision.receipt,publishedAt:890000}}]).reason==="AMBIGUOUS_REVISION"],
 ["admission order",run([third,{...a,receipt:{...a.receipt,availableAt:980000}},revision]).reason==="AMBIGUOUS_REVISION"],
 ["valid shuffled three revisions",run([third,a,revision]).reason==="RETRACTED_OR_DENIED"],
 ["historical cutoff",run([a,revision],req,930000).classification==="VERIFIED_EVENT"],
 ["conflict",run([a,row("b","DENIAL")]).reason==="CONFLICTING_PRIMARY_EVIDENCE"],
 ["duplicate receipt",run([a,a]).state==="INSUFFICIENT_DATA"],
 ["wrong subject",run([row("a","CONFIRMATION",{subjectId:"other"})]).state==="INSUFFICIENT_DATA"],
 ["missing rights",run([{...a,receipt:{...a.receipt,rights:{}}}]).state==="INSUFFICIENT_DATA"],
 ["invalid hash",run([{...a,receipt:{...a.receipt,rawDataHash:"oops"}}]).state==="INSUFFICIENT_DATA"],
 ["future only",run([revision],req,930000).reason==="NO_AVAILABLE_EVIDENCE"],
 ["full evidence is not calibrated",s().reason==="CALIBRATED_MODEL_NOT_APPROVED"&&s().state==="INSUFFICIENT_DATA"],
 ["score confidence null",s().score===null&&s().confidence===null&&s().probability===null&&s().riskSeverity===null],
 ["coverage distinct",s().coverage.componentFraction===1&&s().coverage.marketCoverage===null],
 ["missing component",s([f]).coverage.componentFraction===0.5],
 ["no data",s([]).coverage.admittedComponents===0],
 ["stale component",s([feature("LCX",{featureAt:700000}),g]).diagnostics[0].status==="STALE"],
 ["source failure",s([feature("LCX",{status:"UNAVAILABLE"}),g]).diagnostics[0].status==="UNAVAILABLE"],
 ["invalid number",s([feature("LCX",{values:[{name:"x",unit:"BPS",value:Infinity}]}),g]).diagnostics[0].status==="UNAVAILABLE"],
 ["future receipt",s([feature("LCX",{receipt:receipt("LCX",cutoff+1)}),g]).diagnostics[0].status==="UNADMITTED"],
 ["wrong feature version",s([feature("LCX",{featureVersion:"old"}),g]).diagnostics[0].status==="UNADMITTED"],
 ["duplicate component",s([f,f]).reason==="UNEXPECTED_OR_DUPLICATE_COMPONENT"],
 ["wrong scope",s([feature("LCX",{scopeId:"other"}),g]).reason==="UNEXPECTED_OR_DUPLICATE_COMPONENT"],
 ["repeated input evidence",s([feature("LCX",{inputEvidenceIds:["a","a"]}),g]).diagnostics[0].status==="UNADMITTED"],
 ["self receipt",s([feature("LCX",{inputEvidenceIds:["LCX"]}),g]).diagnostics[0].status==="UNADMITTED"],
 ["empty policy",s([],{...policy,requiredComponents:[]}).reason==="INVALID_POLICY_OR_INPUT"],
 ["metric names enforced",s([feature("LCX",{values:[{name:"fixture",unit:"BPS",value:5}]}),g]).diagnostics[0].status==="UNAVAILABLE"],
 ["wrong unit",s([feature("LCX",{values:metrics.LCX.map((v,i)=>i===0?{...v,unit:"USD"}:v)}),g]).diagnostics[0].status==="UNAVAILABLE"],
 ["depth inconsistency",s([feature("LCX",{values:metrics.LCX.map((v,i)=>i===3?{...v,value:.9}:v)}),g]).diagnostics[0].status==="UNAVAILABLE"],
 ["depth band mismatch",s([feature("LCX",{values:metrics.LCX.map((v,i)=>i===4?{...v,value:100}:v)}),g]).diagnostics[0].status==="UNAVAILABLE"],
 ["correlation out of range",s([f,feature("MCI",{values:metrics.MCI.map((v,i)=>i===0?{...v,value:2}:v)})]).diagnostics[1].status==="UNAVAILABLE"],
 ["incomplete metrics",s([f,feature("MCI",{values:metrics.MCI.slice(1)})]).diagnostics[1].status==="UNAVAILABLE"],
 ["duplicate component receipt",s([f,feature("MCI",{receipt:{...g.receipt,evidenceId:f.receipt.evidenceId}})]).reason==="DUPLICATE_COMPONENT_RECEIPT"],
 ["CSI not systemic scalar",s([feature("CSI")],{...policy,requiredComponents:[{...policy.requiredComponents[0],component:"CSI"}]}).diagnostics[0].status==="MODEL_INPUT_NOT_DEFINED"],
 ["LPM not systemic scalar",s([feature("LPM")],{...policy,requiredComponents:[{...policy.requiredComponents[0],component:"LPM"}]}).diagnostics[0].status==="MODEL_INPUT_NOT_DEFINED"],
 ["TSI not systemic scalar",s([feature("TSI")],{...policy,requiredComponents:[{...policy.requiredComponents[0],component:"TSI"}]}).diagnostics[0].status==="MODEL_INPUT_NOT_DEFINED"],
 ["not commercial",s().commercialReady===false&&s().tradeAuthorized===false]
 ];
 for(const [n,v] of t)if(!v)throw Error(n);
 return t.length;
}
test("technology claim lifecycle and systemic readiness",()=>{checks();});
