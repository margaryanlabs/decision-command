/** S21/S22. Read-only research boundary; does not call the execution firewall,
 * authenticate users, verify signed receipts or authorize deployment. */
const stamp=x=>Number.isSafeInteger(x)&&x>=1e12&&x<=4102444800000;
const str=x=>typeof x==="string"&&x.trim().length>0&&x.length<=256;
const hash=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const sha=x=>typeof x==="string"&&/^[a-f0-9]{40}$/.test(x);
const scopeKeys=["instrumentId","venue","marketType","quoteCurrency","contractSpecId"];
const gates=Object.freeze(["ARCHITECTURE_INTEGRATION","SOURCE_RIGHTS_AND_RAW_VERIFICATION","HISTORICAL_ARCHIVE","POINT_IN_TIME_REPLAY","INDEPENDENT_HOLDOUT","CALIBRATION_AND_MODEL_REVIEW","MULTI_ASSET_COVERAGE","CHARTS_AI_COPILOT","OBSERVER_RUNTIME","PORTFOLIO_MOBILE","HELIX_EXECUTION_ISOLATION","TWO_ACCOUNT_RLS","SECURITY_AND_PRIVACY","NATIVE_BUILD_CI","DEVICE_BROWSER_QA","ROLLBACK_AND_RECOVERY","OWNER_ACCEPTANCE"]);
function helixRiskReference(context,report,now,maxAgeMs){
 const blocked=reason=>Object.freeze({state:"WAIT",reason,reference:null,score:null,tradeAuthorized:false,executionAdmission:"NOT_REQUESTED",executionPolicyUnchanged:true});
 if(!context||!stamp(now)||!Number.isSafeInteger(maxAgeMs)||maxAgeMs<=0||!scopeKeys.every(k=>str(context[k]))||!str(context.actorKey)||!str(context.sessionEpoch)||!str(context.strategyVersion)||!["DISABLED","SHADOW","PAPER"].includes(context.executionMode))return blocked("INVALID_HELIX_CONTEXT");
 if(!report||report.kind!=="SENTINEL_RESEARCH_REFERENCE"||report.actorKey!==context.actorKey||report.sessionEpoch!==context.sessionEpoch||report.strategyVersion!==context.strategyVersion||!scopeKeys.every(k=>report.scope?.[k]===context[k])||report.tradeAuthorized!==false||report.score!==null||report.probability!==null||report.calibratedRisk!==false||report.publicEvidenceOnly!==true||!stamp(report.eventAt)||!stamp(report.observedAt)||!stamp(report.availableAt)||!stamp(report.rightsValidUntil)||report.rightsValidUntil<=now||report.eventAt>report.observedAt||report.observedAt>report.availableAt||report.availableAt>now||now-report.eventAt>maxAgeMs||!str(report.modelVersion)||!["PARTIAL","SOURCE_COMPLETE"].includes(report.coverage)||!Array.isArray(report.evidenceIds)||!report.evidenceIds.length||report.evidenceIds.length>128||report.evidenceIds.some(x=>!hash(x))||new Set(report.evidenceIds).size!==report.evidenceIds.length)return blocked("UNADMITTED_RISK_REFERENCE");
 return Object.freeze({...blocked("RESEARCH_ONLY_NO_EXECUTION_ADMISSION"),reference:Object.freeze({scope:Object.freeze(Object.fromEntries(scopeKeys.map(k=>[k,context[k]]))),eventAt:report.eventAt,observedAt:report.observedAt,availableAt:report.availableAt,rightsValidUntil:report.rightsValidUntil,modelVersion:report.modelVersion,coverage:report.coverage,evidenceIds:Object.freeze([...report.evidenceIds])})});
}
function releaseReadiness(candidate,receipts,now){
 const base={state:"HOLD",commercialReady:false,deployAuthorized:false,tradeAuthorized:false,modelVersion:"sentinel-release-contract-v0.8"};
 const fail=reason=>({...base,reason,diagnostics:[]});
 if(!candidate||!sha(candidate.commitSha)||!sha(candidate.baseSha)||!hash(candidate.manifestDigest)||!str(candidate.releaseId)||!stamp(now)||!Array.isArray(receipts)||receipts.length>gates.length)return fail("INVALID_RELEASE_CANDIDATE");
 const by=new Map(),ids=new Set();
 for(const r of receipts){
  if(!r||!gates.includes(r.gate)||by.has(r.gate)||!str(r.receiptId)||ids.has(r.receiptId)||!hash(r.artifactDigest)||r.commitSha!==candidate.commitSha||r.baseSha!==candidate.baseSha||r.manifestDigest!==candidate.manifestDigest||r.releaseId!==candidate.releaseId||!stamp(r.issuedAt)||r.issuedAt>now||!stamp(r.expiresAt)||r.expiresAt<=r.issuedAt||!["PASS","FAIL","BLOCKED"].includes(r.result)||!str(r.verifierId)||!["SYNTHETIC","INTEGRATED_QA","INDEPENDENT_REVIEW","OWNER_REVIEW"].includes(r.kind))return fail("INVALID_OR_FOREIGN_GATE_RECEIPT");
  by.set(r.gate,r);ids.add(r.receiptId);
 }
 const diagnostics=gates.map(gate=>{
  const r=by.get(gate);
  let status=!r?"MISSING":r.expiresAt<=now?"STALE":r.result!=="PASS"?r.result:r.kind==="SYNTHETIC"?"SYNTHETIC_ONLY":"RECEIPT_ASSERTED";
  if(status==="RECEIPT_ASSERTED"&&((gate==="OWNER_ACCEPTANCE"&&r.kind!=="OWNER_REVIEW")||(["INDEPENDENT_HOLDOUT","CALIBRATION_AND_MODEL_REVIEW","SECURITY_AND_PRIVACY","SOURCE_RIGHTS_AND_RAW_VERIFICATION"].includes(gate)&&r.kind!=="INDEPENDENT_REVIEW")))status="WRONG_REVIEW_KIND";
  return {gate,status,receiptId:r?.receiptId??null};
 });
 const asserted=diagnostics.filter(x=>x.status==="RECEIPT_ASSERTED").length;
 return {...base,reason:asserted===gates.length?"INDEPENDENT_RECEIPT_AUTHENTICATION_AND_RELEASE_APPROVAL_REQUIRED":"RELEASE_EVIDENCE_INCOMPLETE",commitSha:candidate.commitSha,releaseId:candidate.releaseId,required:gates.length,asserted,diagnostics};
}
export {gates,helixRiskReference,releaseReadiness};
