// Offline acceptance inventory, never an execution permission.
export const specs={
 A:{classification:'NATIVE_PAPER_SIMULATOR_PARTIAL_ACCEPTANCE',count:25,paths:['src/domain/veto-helix-paper-input.ts','src/domain/veto-helix-paper-recovery.ts','src/domain/veto-helix-paper-simulator.ts','src/domain/veto-helix-research.ts','tests/veto-helix-paper-boundary-q014e.test.mjs','tests/veto-helix-paper-input-q014e.test.mjs','tests/veto-helix-paper-recovery-q014f.test.mjs','tests/veto-helix-paper-lifecycle-q015a.test.mjs']},
 B:{classification:'FUNDING_STAGING_SOURCE_HARDENING_NATIVE_HELPER_TESTS',count:12,paths:['src/domain/veto-helix-paper-input.ts','tests/veto-helix-funding-integrity-q015b.test.mjs']},
 C:{classification:'REAL_MARKET_NETWORK_PROBE_BLOCKED_TERMINAL_GATE_HARDENED',count:9,paths:['research/helix/q010f/completion.mjs','research/helix/q010f/completion.test.mjs']},
 D:{classification:'NATIVE_SYNTHETIC_INTEGRATED_RESEARCH_TESTS',count:17,paths:['research/helix/q014b/envelope.mjs','research/helix/q014d/sensitivity.mjs','research/helix/q012e/selector.mjs','research/helix/q015d/integrate.mjs','research/helix/q015d/integrate.test.mjs']},
 E:{classification:'NATIVE_SYNTHETIC_PROSPECTIVE_INFERENCE_PREPARATION',count:13,paths:['research/helix/q012f/ledger.mjs','research/helix/q015e/inference.mjs','research/helix/q015e/inference.test.mjs']}
};
export function releaseInventory(receipts,current){
 const rows=Object.entries(specs).map(([id,s])=>{
  const r=receipts?.[id],t=id==='D'?r?.tests:r?.nativeTests;
  const hashes=id==='A'?{...r?.verifiedOriginalBlobs,[s.paths.at(-1)]:r?.newLifecycleLocalBlob}:Array.isArray(r?.localBlobHashes)?Object.fromEntries(r.localBlobHashes.filter(x=>x&&typeof x.path==='string').map(x=>[x.path,x.sha])):r?.localBlobHashes;
  const valid=!!r&&r.classification===s.classification&&t?.total===s.count&&t?.passed===s.count&&t?.failed===0&&t?.skipped===0&&r.paperAuthorized===false&&r.liveAuthorized===false&&hashes&&Object.keys(hashes).length===s.paths.length&&s.paths.every(p=>typeof hashes[p]==='string'&&/^[0-9a-f]{40}$/.test(hashes[p]));
  if(!valid)return {id,status:'RECEIPT_INVALID',recordedTests:0,matchingTests:0,drift:[]};
  const drift=s.paths.filter(p=>current?.[p]!==hashes[p]).map(p=>({path:p,expected:hashes[p],current:current?.[p]??null}));
  return {id,status:drift.length?'SOURCE_DRIFT':'RECORDED_DIAGNOSTIC_MATCH',recordedTests:s.count,matchingTests:drift.length?0:s.count,drift};
 });
 const blockers=['FULL_CURRENT_RUNTIME_AND_QA_PACKAGE_NOT_ACCEPTED','FUNDING_TIMELINE_AND_DATABASE_TRANSACTIONS_NOT_VERIFIED','REAL_SYNCHRONIZED_MARKET_CAPTURE_NOT_VERIFIED','STRATEGY_EXECUTION_AND_SCALE_TRANSFER_NOT_VALIDATED','INDEPENDENT_PROSPECTIVE_EVIDENCE_NOT_VERIFIED','OWNER_RELEASE_AUTHORIZATION_NOT_VERIFIED'];
 if(rows.some(r=>r.status!=='RECORDED_DIAGNOSTIC_MATCH'))blockers.unshift('DIAGNOSTIC_RECEIPT_MISMATCH_OR_SOURCE_DRIFT');
 return {classification:'OFFLINE_RELEASE_INVENTORY_ONLY',status:'WAIT',paperReady:false,paperAuthorized:false,liveAuthorized:false,independentValidation:false,receiptOriginVerified:false,recordedTests:rows.reduce((s,r)=>s+r.recordedTests,0),matchingReceiptTests:rows.reduce((s,r)=>s+r.matchingTests,0),rows,blockers};
}
