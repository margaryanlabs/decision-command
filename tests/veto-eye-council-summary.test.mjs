import test from "node:test";
import assert from "node:assert/strict";
import {summarizeEyeCouncil,eyeCouncilRole,readEyeCouncilReport,readEyeMemoryComparison} from "../src/domain/eye-council-summary.ts";
const completed=role=>({role,status:"COMPLETED",text:"Observed evidence."});
const valid=["analyst","challenger","synthesizer"].map(completed);
test("complete synthesis requires all core assessments and successful status",()=>{
  const result=summarizeEyeCouncil("COMPLETED",valid);assert.equal(result.complete,true);assert.equal(result.synthesis,"Observed evidence.");assert.equal(result.completed,3);assert.equal(result.specialists.length,2);
});
test("blocked, partial, duplicate or unknown roles never become final synthesis",()=>{
  assert.equal(summarizeEyeCouncil("INCOMPLETE",valid).synthesis,null);
  assert.equal(summarizeEyeCouncil("COMPLETED",[valid[0],{role:"challenger",status:"UNAVAILABLE",text:null},valid[2]]).synthesis,null);
  assert.equal(summarizeEyeCouncil("COMPLETED",[valid[0],valid[0],valid[2]]).synthesis,null);
  assert.equal(summarizeEyeCouncil("COMPLETED",[...valid,completed("unknown")]).synthesis,null);
  assert.equal(summarizeEyeCouncil("COMPLETED",[valid[0],valid[1],{...valid[2],text:" "}]).synthesis,null);
});
test("role labels localize without exposing raw unknown keys",()=>{
  assert.equal(eyeCouncilRole("challenger",true),"Независимая проверка");
  assert.equal(eyeCouncilRole("unknown",false),"Researcher");
});

const observation=id=>({id,status:"OBSERVED",source:"Official",sourceUrl:"https://data.worldbank.org/indicator/example",period:"2025",unit:"%",detail:null,value:1});
const envelope={schema:"veto-research-council/v1",decision:"WAIT",authorizes_trade:false,status:"COMPLETED",run_id:"11111111-1111-4111-8111-111111111111",evidence_hash:"a".repeat(64),model:"model",observations:["MACRO","RATES","FX"].map(observation),stages:valid,geopolitics:{status:"NOT_REQUESTED",headlines:[]}};
test("Council response schema rejects malformed data and trade authority",()=>{
  assert.ok(readEyeCouncilReport(envelope));
  for(const raw of [null,{...envelope,stages:null},{...envelope,authorizes_trade:true},{...envelope,decision:"BUY"},{...envelope,evidence_hash:"bad"},{...envelope,observations:[]},{...envelope,stages:[...valid,valid[0]]}])assert.equal(readEyeCouncilReport(raw),null);
});
test("unsafe source and headline links cannot reach the report",()=>{
  for(const sourceUrl of ["javascript:alert(1)","http://example.com","https://example.com@evil.test/","https://127.0.0.1/"])assert.equal(readEyeCouncilReport({...envelope,observations:[{...observation("MACRO"),sourceUrl},...envelope.observations.slice(1)]}),null);
  assert.equal(readEyeCouncilReport({...envelope,geopolitics:{status:"OBSERVED",headlines:[{id:"GEO_1",title:"Headline",source:"Example",url:"javascript:alert(1)",observedAt:"2026-11-24T00:00:00Z",clock:"PUBLISHER_PUBLISHED"}]}}),null);
});
test("valid incomplete research may be displayed, never as completed synthesis",()=>{
  const incomplete={...envelope,status:"INCOMPLETE",stages:[valid[0],{role:"challenger",status:"UNAVAILABLE",text:null},{role:"synthesizer",status:"BLOCKED",text:null}]};
  assert.ok(readEyeCouncilReport(incomplete));assert.equal(summarizeEyeCouncil(incomplete.status,incomplete.stages).synthesis,null);
  assert.equal(readEyeCouncilReport({...incomplete,status:"COMPLETED"}),null);
});

test("Provider response IDs are unique, status-bound and counted separately from completed stages",()=>{
  const stages=valid.map((s,i)=>({...s,response_id:"resp_"+i}));
  const report=readEyeCouncilReport({...envelope,stages});
  assert.ok(report);
  assert.equal(summarizeEyeCouncil(report.status,report.stages).providerReceipts,3);
  assert.equal(summarizeEyeCouncil(envelope.status,envelope.stages).providerReceipts,0);
  assert.equal(readEyeCouncilReport({...envelope,stages:stages.map(s=>({...s,response_id:"same"}))}),null);
  assert.equal(readEyeCouncilReport({...envelope,stages:[{...stages[0],response_id:null},...stages.slice(1)]}),null);
});

test("Memory comparison is bound to two selected runs and cannot authorize trade",()=>{
  const before=envelope.run_id,after="22222222-2222-4222-8222-222222222222";
  const x={schema:"veto-eye/memory-comparison/v1",before_run_id:before,after_run_id:after,before_finished_at:"2026-11-29T10:00:00Z",after_finished_at:"2026-11-30T10:00:00Z",same_evidence_hash:false,decision:"WAIT",authorizes_trade:false,rows:[{id:"MACRO",state:"SAME_PERIOD_VALUE_CHANGED",delta:.5,unit:"%",before_period:"2025",after_period:"2025"}]};
  assert.ok(readEyeMemoryComparison(x,before,after));
  assert.equal(readEyeMemoryComparison(x,after,before),null);
  assert.equal(readEyeMemoryComparison({...x,authorizes_trade:true},before,after),null);
  assert.equal(readEyeMemoryComparison({...x,rows:[{...x.rows[0],state:"UNAVAILABLE"}]},before,after),null);
  assert.equal(readEyeMemoryComparison({...x,rows:[{...x.rows[0],state:"NEW_PERIOD"}]},before,after),null);
  assert.equal(readEyeMemoryComparison({...x,rows:[...x.rows,...x.rows]},before,after),null);
});


test("Archived headline sample counts are optional, bounded and internally consistent",()=>{
 const before=envelope.run_id,after="22222222-2222-4222-8222-222222222222";
 const x={schema:"veto-eye/memory-comparison/v1",before_run_id:before,after_run_id:after,before_finished_at:"2026-11-29T10:00:00Z",after_finished_at:"2026-11-30T10:00:00Z",same_evidence_hash:false,decision:"WAIT",authorizes_trade:false,rows:[{id:"MACRO",state:"UNCHANGED",delta:0,unit:"%",before_period:"2025",after_period:"2025"}]};
 const sample={state:"SAMPLE_COMPARISON",before_count:2,after_count:3,added:2,absent:1,retained:1,changed:1};
 assert.ok(readEyeMemoryComparison({...x,headline_sample:sample},before,after));
 for(const patch of [{changed:2},{added:1},{retained:-1},{before_count:21},{added:"2"},{state:"UNAVAILABLE"}])
  assert.equal(readEyeMemoryComparison({...x,headline_sample:{...sample,...patch}},before,after),null);
 assert.ok(readEyeMemoryComparison({...x,headline_sample:{state:"UNAVAILABLE",before_count:null,after_count:null,added:null,absent:null,retained:null,changed:null}},before,after));
});
