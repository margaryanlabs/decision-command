export function validationAdmission(candidate,receipt){
 const out=(reason,details=[])=>({status:"WAIT",reason,details,validationVerified:false,selectedStrategy:null,probability:null,paperAuthorized:false,liveAuthorized:false});
 if(!candidate||typeof candidate.id!=="string"||!candidate.id||typeof candidate.version!=="string"||!candidate.version)return out("INVALID_CANDIDATE");
 if(candidate.economicEligible!==true)return out("REJECTED_ECONOMICS");
 if(!receipt||typeof receipt!=="object")return out("NO_PROSPECTIVE_EVIDENCE");
 const reasons=[],day=86400000,integer=x=>Number.isSafeInteger(x)&&x>=0,hash=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
 if(receipt.candidateId!==candidate.id||receipt.version!==candidate.version)reasons.push("CANDIDATE_VERSION_MISMATCH");
 if(!integer(receipt.lockedAt)||!integer(receipt.start)||!integer(receipt.end)||receipt.start<=receipt.lockedAt||receipt.end-receipt.start<90*day||receipt.start%day||receipt.end%day)reasons.push("INVALID_PROSPECTIVE_WINDOW");
 if(!integer(receipt.closedEvents)||receipt.closedEvents<100)reasons.push("INSUFFICIENT_EVENTS");
 if(receipt.nonoverlap!==true||receipt.noRetuning!==true||receipt.fixedEnd!==true)reasons.push("PROTOCOL_DEVIATION");
 if(!hash(receipt.protocolHash)||!hash(receipt.eventHash)||!hash(receipt.sourceManifestHash)||!hash(receipt.costModelHash))reasons.push("MISSING_INTEGRITY_RECEIPTS");
 if(receipt.actualCostsReconciled!==true||!Number.isFinite(receipt.stressBps)||receipt.stressBps<25||!Number.isFinite(receipt.actualCostFloorBps)||receipt.actualCostFloorBps<0||receipt.stressBps<receipt.actualCostFloorBps)reasons.push("COST_EVIDENCE_VETO");
 if(!Number.isFinite(receipt.baseMeanBps)||receipt.baseMeanBps<=0||!Number.isFinite(receipt.stressMeanBps)||receipt.stressMeanBps<=0||!Number.isFinite(receipt.adjustedLowerBps)||receipt.adjustedLowerBps<=0||receipt.adjustedLowerBps>receipt.stressMeanBps)reasons.push("NO_POSITIVE_ECONOMIC_EVIDENCE");
 if(!integer(receipt.familySize)||receipt.familySize<1||receipt.blockDays!==7||!integer(receipt.replicates)||receipt.replicates<10000||!Number.isFinite(receipt.alpha)||Math.abs(receipt.alpha-.05/receipt.familySize)>1e-12||receipt.includesZeroDays!==true)reasons.push("INFERENCE_PROTOCOL_VETO");
 if(!Number.isFinite(receipt.maxMarkedDrawdownPct)||receipt.maxMarkedDrawdownPct<0||receipt.maxMarkedDrawdownPct>8)reasons.push("DRAWDOWN_VETO");
 if(typeof receipt.reviewerId!=="string"||!receipt.reviewerId.trim()||receipt.reviewerIndependent!==true)reasons.push("NO_INDEPENDENT_REVIEW_RECEIPT");
 return reasons.length?out("RECEIPT_REJECTED",reasons):out("EXTERNAL_VERIFICATION_REQUIRED",["UNVERIFIED_CALLER_ASSERTIONS","NO_TRADE_AUTHORITY"]);
}
export function auditRegistry(e,forward){
 if(e?.classification!=="RETROSPECTIVE_CAUSAL_SELECTION_DIAGNOSTIC"||!Array.isArray(e.results)||e.results.length!==3)throw Error("INVALID_EVIDENCE");
 const pairs=["BTCUSDT/ETHUSDT","BTCUSDT/SOLUSDT","ETHUSDT/SOLUSDT"],ids=pairs.flatMap(p=>["reversion","continuation"].map(d=>p+":"+d)),bounds=[Date.UTC(2025,6,1),Date.UTC(2025,9,1),Date.UTC(2026,0,1)];
 e.results.forEach((w,i)=>{if(w.asOf!==bounds[i]||w.completedWindows!==i+1||!Array.isArray(w.rows)||w.rows.length!==6||w.rows.some((r,j)=>r.pair+":"+r.direction!==ids[j]||typeof r.eligible!=="boolean")||w.eligibleCount!==w.rows.filter(r=>r.eligible).length)throw Error("INVALID_REGISTRY_WINDOW");});
 const last=e.results[2];
 const candidates=last.rows.map(r=>{const id=r.pair+":"+r.direction,candidate={id,version:"Q011E",economicEligible:r.eligible};return {...candidate,admission:validationAdmission(candidate,null)};});
 return {classification:"INDEPENDENT_VALIDATION_NOT_PERFORMED",historicalCandidates:candidates.length,eligibleAtBoundaries:e.results.map(w=>({asOf:w.asOf,count:w.eligibleCount})),rejectedEconomics:candidates.filter(c=>!c.economicEligible).length,forwardDatasetCollected:forward?.forwardDatasetCollected===true,forwardDatasetVerified:false,holdoutConsumed:false,candidates,paperAuthorized:false,liveAuthorized:false};
}
