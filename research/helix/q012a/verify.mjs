import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {isDeepStrictEqual} from 'node:util';
import {pathToFileURL} from 'node:url';
const stages=[['a','statistical'],['b','replay'],['c','stability'],['d','probability'],['e','selector'],['f','validation']];
const evidenceNames={b:'REPLAY',c:'STABILITY',d:'PROBABILITY',e:'ADAPTIVE',f:'INDEPENDENT_VALIDATION'};
const fKeys=['classification','historicalCandidates','eligibleAtBoundaries','rejectedEconomics','forwardDatasetCollected','forwardDatasetVerified','holdoutConsumed','candidates','paperAuthorized','liveAuthorized'];
export function compareEvidence(stage,actual,recorded){
 if(!Object.hasOwn(evidenceNames,stage)||!recorded||typeof recorded!=='object')return false;
 const expected=stage==='f'?Object.fromEntries(fKeys.map(k=>[k,recorded[k]])):recorded.results;
 if(stage==='f'&&fKeys.some(k=>!Object.hasOwn(recorded,k)))return false;
 if(stage!=='f'&&!Array.isArray(expected))return false;
 return isDeepStrictEqual(actual,expected);
}
export function verify({cwd=process.cwd(),run=spawnSync,read=readFileSync}={}){
 const rows=[];
 const command=(args)=>{const r=run(process.execPath,args,{cwd,encoding:'utf8',timeout:120000,maxBuffer:16*1024*1024,shell:false});if(r.error||r.signal||r.status!==0)throw Error(r.error?.message||`exit=${r.status}, signal=${r.signal??'none'}`);return r.stdout;};
 let integrityOK=false;
 try{const v=JSON.parse(command(['research/helix/q012b/run.mjs']));integrityOK=v.classification==='CAPTURE_INTEGRITY_ONLY'&&v.scope==='BINANCE_USDM_2025_Q004B'&&v.hashChecks===30&&v.hashPassed===30&&v.chronologyChecks===12&&v.chronologyPassed===12&&v.failed===0;rows.push({stage:'preflight',kind:'manifest-integrity',ok:integrityOK,...(integrityOK?{}:{reason:'INTEGRITY_REPORT_MISMATCH'})});}catch(e){rows.push({stage:'preflight',kind:'manifest-integrity',ok:false,reason:String(e.message)});}
 for(const [stage,name] of stages){
  try{command(['--test',`tests/veto-helix-q011${stage}-${name}.test.mjs`]);rows.push({stage,kind:'node-test',ok:true});}catch(e){rows.push({stage,kind:'node-test',ok:false,reason:String(e.message)});}
  if(stage==='a')continue;
  if(!integrityOK){rows.push({stage,kind:'exact-replay',ok:false,reason:'INTEGRITY_PREFLIGHT_FAILED'});continue;}
  try{const actual=JSON.parse(command([`research/helix/q011${stage}/run.mjs`]));const recorded=JSON.parse(read(`${cwd}/docs/helix/HELIX_Q011${stage.toUpperCase()}_${evidenceNames[stage]}_RESULTS_20261128.json`,'utf8'));const ok=compareEvidence(stage,actual,recorded);rows.push({stage,kind:'exact-replay',ok,...(ok?{}:{reason:'EVIDENCE_MISMATCH'})});}catch(e){rows.push({stage,kind:'exact-replay',ok:false,reason:String(e.message)});}
 }
 return {classification:'LOCAL_REPRODUCIBILITY_ONLY',nodeVersion:process.version,passed:rows.filter(r=>r.ok).length,total:rows.length,ok:rows.every(r=>r.ok),rows,independentValidation:false,paperAuthorized:false,liveAuthorized:false};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){const report=verify();console.log(JSON.stringify(report,null,2));if(!report.ok)process.exitCode=1;}
