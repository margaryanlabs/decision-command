/** Research evaluation only. CORE must verify archived clocks, bytes and
 * constituent membership upstream. No actual crisis labels or model supplied. */
const stamp=x=>Number.isSafeInteger(x)&&x>0;
const str=x=>typeof x==="string"&&x.trim().length>0&&x.length<=256;
const digest=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const ratio=(n,d)=>d?n/d:null;
const fail=reason=>({state:"INSUFFICIENT_DATA",reason,validated:false,tradeAuthorized:false,modelVersion:"sentinel-validation-v0.5"});
function clock(r,cutoff){
 return !!r&&[r.sourceId,r.recordId,r.revision,r.evidenceId,r.rightsReceiptId].every(str)&&digest(r.contentSha256)&&r.researchRights===true&&[r.observedAt,r.publishedAt,r.acquiredAt,r.admittedAt].every(stamp)&&r.observedAt<=r.publishedAt&&r.publishedAt<=r.acquiredAt&&r.acquiredAt<=r.admittedAt&&r.admittedAt<=cutoff;
}
function plan(p){
 if(!p||![p.scopeId,p.labelDefinitionId,p.modelId,p.universeReceiptId,p.datasetId,p.freezeReceiptId].every(str)||!digest(p.modelDigest)||!digest(p.labelDefinitionDigest)||!["SYNTHETIC","ARCHIVED_RESEARCH"].includes(p.datasetKind))return false;
 const t=[p.trainStart,p.trainEnd,p.validationStart,p.validationEnd,p.frozenAt,p.holdoutStart,p.holdoutEnd];
 return t.every(stamp)&&t.every((v,i)=>!i||t[i-1]<v)&&stamp(p.intervalMs)&&stamp(p.horizonMs)&&p.horizonMs>=p.intervalMs&&p.horizonMs%p.intervalMs===0&&p.validationStart-p.trainEnd>p.horizonMs&&p.holdoutStart-p.validationEnd>p.horizonMs&&(p.holdoutEnd-p.holdoutStart)%p.intervalMs===0&&(p.holdoutEnd-p.holdoutStart)/p.intervalMs<=10000&&p.holdoutEnd-p.holdoutStart>=p.horizonMs&&Number.isSafeInteger(p.holdoutEnd+p.horizonMs);
}
function evaluateWarnings(p,decisions,archive,evaluationCutoff){
 if(!plan(p)||!stamp(evaluationCutoff)||!Array.isArray(decisions)||!archive||!Array.isArray(archive.events)||archive.events.length>10000)return fail("INVALID_EVALUATION_CONTRACT");
 const start=p.holdoutStart,end=p.holdoutEnd,h=p.horizonMs,step=p.intervalMs,tail=end+h;
 if(evaluationCutoff<tail||archive.scopeId!==p.scopeId||archive.datasetId!==p.datasetId||archive.labelDefinitionId!==p.labelDefinitionId||archive.labelDefinitionDigest!==p.labelDefinitionDigest||archive.startAt!==start||archive.endAt!==tail||archive.labelCoverage!=="COMPLETE_FOR_DECLARED_DEFINITION"||!clock(archive.receipt,evaluationCutoff)||archive.receipt.observedAt<tail||!Array.isArray(archive.eventEvidenceIds)||archive.eventEvidenceIds.length!==archive.events.length)return fail("LABEL_WINDOW_NOT_COMPLETE");
 const ids=new Set(),onsets=new Set(),labelIds=new Set(archive.eventEvidenceIds);
 if(labelIds.size!==archive.events.length||labelIds.has(archive.receipt.evidenceId))return fail("INVALID_LABEL_MANIFEST");
 for(const e of archive.events){
  if(!e||!str(e.eventId)||ids.has(e.eventId)||!stamp(e.onsetAt)||e.onsetAt<start||e.onsetAt>tail||onsets.has(e.onsetAt)||e.scopeId!==p.scopeId||e.labelDefinitionId!==p.labelDefinitionId||!clock(e.receipt,evaluationCutoff)||e.receipt.observedAt<e.onsetAt||e.receipt.admittedAt>archive.receipt.admittedAt||!labelIds.delete(e.receipt.evidenceId))return fail("INVALID_EVENT_LABEL");
  ids.add(e.eventId);onsets.add(e.onsetAt);
 }
 // Explicit outcome receipts must never become input features, including aliases.
 const outcomeReceipts=[archive.receipt,...archive.events.map(x=>x.receipt)];
 const outcomeIds=new Set(outcomeReceipts.map(x=>x.evidenceId));
 const recordKey=x=>JSON.stringify([x.sourceId,x.recordId]);
 const outcomeRecords=new Set(outcomeReceipts.map(recordKey));
 const outcomeDigests=new Set(outcomeReceipts.map(x=>x.contentSha256));
 const events=[...archive.events].sort((a,b)=>a.onsetAt-b.onsetAt);
 // Non-overlap under declared prediction horizon avoids ambiguous episode attribution.
 if(events.some((e,i)=>i>0&&e.onsetAt-events[i-1].onsetAt<=h))return fail("OVERLAPPING_CRISIS_LABELS");
 const expected=(end-start)/step+1;
 if(decisions.length!==expected)return fail("MISSING_DECISION_SLOTS");
 let tp=0,fp=0,tn=0,fn=0,unavailable=0,positive=0,unavailablePositive=0;
 const evaluated=[],decisionIds=new Set();
 let eventIndex=0;
 for(let i=0;i<expected;i++){
  const d=decisions[i],at=start+i*step;
  if(!d||d.at!==at||d.scopeId!==p.scopeId||d.modelId!==p.modelId||d.modelDigest!==p.modelDigest||!["ALERT","QUIET","UNAVAILABLE"].includes(d.state)||!str(d.decisionId)||decisionIds.has(d.decisionId)||!Array.isArray(d.featureReceipts)||d.featureReceipts.length>256)return fail("INVALID_DECISION_SLOT");
  decisionIds.add(d.decisionId);
  if(d.state!=="UNAVAILABLE"){
   if(!stamp(d.featureCutoff)||d.featureCutoff>at||!d.featureReceipts.length||d.featureReceipts.some(q=>!clock(q,d.featureCutoff))||new Set(d.featureReceipts.map(q=>q.evidenceId)).size!==d.featureReceipts.length)return fail("LOOKAHEAD_OR_MISSING_FEATURE_EVIDENCE");
   if(d.featureReceipts.some(q=>outcomeIds.has(q.evidenceId)||outcomeRecords.has(recordKey(q))||outcomeDigests.has(q.contentSha256)))return fail("OUTCOME_EVIDENCE_IN_FEATURES");
  }else if(d.featureReceipts.length||d.featureCutoff!==null)return fail("INVALID_UNAVAILABLE_SLOT");
  while(eventIndex<events.length&&events[eventIndex].onsetAt<=at)eventIndex++;
  const event=events[eventIndex],hit=!!event&&event.onsetAt<=at+h;
  if(hit)positive++;
  if(d.state==="UNAVAILABLE"){unavailable++;if(hit)unavailablePositive++}
  else if(d.state==="ALERT"){if(hit)tp++;else fp++}
  else if(hit)fn++;else tn++;
  evaluated.push({at,state:d.state,eventId:hit?event.eventId:null});
 }
 // Event recall restricted to fully observable decision-grid lookback; missing
 // monitoring is unknown unless an actual alert exists, never silently quiet.
 const eligible=events.filter(e=>e.onsetAt>=start+h&&e.onsetAt<=end);
 const eventResults=eligible.map(e=>{
  const look=evaluated.filter(d=>d.at>=e.onsetAt-h&&d.at<e.onsetAt);
  const first=look.find(d=>d.state==="ALERT"&&d.eventId===e.eventId);
  return {eventId:e.eventId,status:first?"DETECTED":look.some(d=>d.state==="UNAVAILABLE")||!look.length?"UNKNOWN":"MISSED",leadTimeMs:first?e.onsetAt-first.at:null};
 });
 // Observable contiguous alert runs, not true alert episodes across missing slots.
 const alertRuns=[];
 for(let i=0;i<evaluated.length;){
  if(evaluated[i].state!=="ALERT"){i++;continue}
  const from=i,matched=new Set();
  while(i<evaluated.length&&evaluated[i].state==="ALERT"){if(evaluated[i].eventId!==null)matched.add(evaluated[i].eventId);i++}
  const boundaryUnknown=from===0||i===evaluated.length||evaluated[from-1]?.state==="UNAVAILABLE"||evaluated[i]?.state==="UNAVAILABLE";
  alertRuns.push({startAt:evaluated[from].at,endAt:evaluated[i-1].at,slots:i-from,matchedEventIds:[...matched],status:matched.size?"MATCHED_OBSERVED_RUN":boundaryUnknown?"UNKNOWN_BOUNDARY":"FALSE_OBSERVED_RUN",boundaryUnknown});
 }
 const matchedRuns=alertRuns.filter(x=>x.status==="MATCHED_OBSERVED_RUN").length,falseRuns=alertRuns.filter(x=>x.status==="FALSE_OBSERVED_RUN").length;
 const detected=eventResults.filter(x=>x.status==="DETECTED"),missed=eventResults.filter(x=>x.status==="MISSED").length,unknown=eventResults.length-detected.length-missed;
 const leads=detected.map(x=>x.leadTimeMs).sort((a,b)=>a-b);
 const median=leads.length?(leads[Math.floor((leads.length-1)/2)]+leads[Math.floor(leads.length/2)])/2:null;
 return {state:"RESEARCH_EVALUATION",modelVersion:"sentinel-validation-v0.5",datasetKind:p.datasetKind,scopeId:p.scopeId,modelId:p.modelId,labelDefinitionId:p.labelDefinitionId,decisionSlots:expected,unavailableSlots:unavailable,monitoringCoverage:ratio(expected-unavailable,expected),slotMetrics:{tp,fp,tn,fn,positiveSlots:positive,unavailablePositiveSlots:unavailablePositive,precision:ratio(tp,tp+fp),recallOnAvailableSlots:ratio(tp,tp+fn),falsePositiveRate:ratio(fp,fp+tn)},baselineAlwaysQuietOnSameAvailableSlots:{tp:0,fp:0,tn:fp+tn,fn:tp+fn},eventMetrics:{eligible:eligible.length,detected:detected.length,missed,unknown,recallOnKnownEvents:ratio(detected.length,detected.length+missed),conservativeDetectionFraction:ratio(detected.length,eligible.length),medianLeadTimeMs:median,results:eventResults},alertRunMetrics:{definition:"CONTIGUOUS_OBSERVED_ALERT_SLOTS_NOT_LATENT_EPISODES",runs:alertRuns.length,matchedRuns,falseRuns,unknownBoundaryRuns:alertRuns.length-matchedRuns-falseRuns,falseRunFractionOnClassifiedRuns:ratio(falseRuns,matchedRuns+falseRuns),results:alertRuns},labelReceiptId:archive.receipt.evidenceId,validated:false,tradeAuthorized:false,statisticalCalibration:null};
}
export {evaluateWarnings};
