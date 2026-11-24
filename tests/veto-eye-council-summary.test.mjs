import test from "node:test";
import assert from "node:assert/strict";
import {summarizeEyeCouncil,eyeCouncilRole} from "../src/domain/eye-council-summary.ts";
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
