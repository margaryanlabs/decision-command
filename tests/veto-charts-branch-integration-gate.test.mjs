import {test} from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join,dirname} from "node:path";
import {spawnSync,execFileSync} from "node:child_process";

const gate=new URL("../scripts/veto-charts-branch-integration-gate.mjs",import.meta.url);
function git(cwd,...args){
  return execFileSync("git",args,{cwd,encoding:"utf8"}).trim();
}
function fixture(t){
  const cwd=mkdtempSync(join(tmpdir(),"veto-branch-gate-"));
  t.after(()=>rmSync(cwd,{recursive:true,force:true}));
  git(cwd,"init","-q","-b","main");
  git(cwd,"config","user.name","CI Test");
  git(cwd,"config","user.email","ci@example.invalid");
  change(cwd,"docs/base.md","base\n");
  commit(cwd,"base");
  const base=git(cwd,"rev-parse","HEAD");
  return {cwd,base};
}
function change(cwd,path,content){
  const absolute=join(cwd,path);
  mkdirSync(dirname(absolute),{recursive:true});
  writeFileSync(absolute,content);
}
function commit(cwd,message){
  git(cwd,"add","--all");
  git(cwd,"commit","-qm",message);
  return git(cwd,"rev-parse","HEAD");
}
function run(cwd,base,...heads){
  const result=spawnSync(process.execPath,[gate.pathname,
    "--base",base,"--heads",...heads],{cwd,encoding:"utf8"});
  return {
    status:result.status,
    value:result.stdout.trim()?JSON.parse(result.stdout):null,
    stderr:result.stderr,
  };
}
test("disjoint clean changes remain review-required, never production-ready",t=>{
  const {cwd,base}=fixture(t);
  git(cwd,"switch","-qc","fix-a");
  change(cwd,"docs/a.md","a\n");commit(cwd,"a");
  git(cwd,"switch","-q","main");
  git(cwd,"switch","-qc","fix-b");
  change(cwd,"docs/b.md","b\n");commit(cwd,"b");
  const r=run(cwd,base,"fix-a","fix-b");
  assert.equal(r.status,0);
  assert.equal(r.value.decision,"REVIEW_REQUIRED");
  assert.deepEqual(r.value.blockers,[]);
});
test("independent branches editing one file are blocked",t=>{
  const {cwd,base}=fixture(t);
  git(cwd,"switch","-qc","fix-a");
  change(cwd,"docs/base.md","edit from A\n");commit(cwd,"A");
  git(cwd,"switch","-q","main");
  git(cwd,"switch","-qc","fix-b");
  change(cwd,"docs/base.md","edit from B\n");commit(cwd,"B");
  const r=run(cwd,base,"fix-a","fix-b");
  assert.equal(r.status,1);
  assert.ok(r.value.blockers.includes("INDEPENDENT_BRANCH_FILE_COLLISION"));
  assert.deepEqual(r.value.independentFileCollisions[0].paths,["docs/base.md"]);
});
test("branches forked before latest deployed SHA cannot be released directly",t=>{
  const {cwd,base:old}=fixture(t);
  git(cwd,"switch","-qc","old-feature");
  change(cwd,"docs/old.md","old\n");commit(cwd,"feature");
  git(cwd,"switch","-q","main");
  change(cwd,"docs/production.md","new live\n");
  const deployed=commit(cwd,"live");
  git(cwd,"switch","-qc","current-feature");
  change(cwd,"docs/new.md","new\n");commit(cwd,"new");
  const r=run(cwd,deployed,"old-feature","current-feature");
  assert.equal(r.status,1);
  assert.ok(r.value.staleBranches.includes("old-feature"));
  assert.ok(r.value.blockers.includes("BRANCH_NOT_DESCENDED_FROM_DEPLOYED_BASE"));
  assert.notEqual(old,deployed);
});
test("intentionally stacked branches do not generate false file conflicts",t=>{
  const {cwd,base}=fixture(t);
  git(cwd,"switch","-qc","layer-a");
  change(cwd,"docs/base.md","layer A\n");commit(cwd,"A");
  git(cwd,"switch","-qc","layer-b");
  change(cwd,"docs/base.md","layer B\n");commit(cwd,"B");
  const r=run(cwd,base,"layer-a","layer-b");
  assert.equal(r.status,0);
  assert.deepEqual(r.value.independentFileCollisions,[]);
});
test("sensitive market changes require explicit manual QA",t=>{
  const {cwd,base}=fixture(t);
  git(cwd,"switch","-qc","market-change");
  change(cwd,"src/data/market/venue.ts","export const data=1;\n");commit(cwd,"market");
  git(cwd,"switch","-q","main");
  git(cwd,"switch","-qc","docs-change");
  change(cwd,"docs/note.md","note\n");commit(cwd,"docs");
  const r=run(cwd,base,"market-change","docs-change");
  assert.equal(r.status,1);
  assert.ok(r.value.blockers.includes("SENSITIVE_CHANGE_REQUIRES_MANUAL_REVIEW"));
  assert.deepEqual(r.value.highRiskChanges[0].paths,["src/data/market/venue.ts"]);
});
test("missing or non-exact baseline must fail closed",t=>{
  const {cwd,base}=fixture(t);
  const r=run(cwd,base.slice(0,12),"main","main");
  assert.equal(r.status,2);
  assert.equal(r.value,null);
  assert.match(r.stderr,/INVALID_ARGUMENTS/);
});

test("rename in one branch conflicts with edits to the original filename",t=>{
  const {cwd,base}=fixture(t);
  git(cwd,"switch","-qc","rename-a");
  git(cwd,"mv","docs/base.md","docs/renamed.md");commit(cwd,"rename");
  git(cwd,"switch","-q","main");
  git(cwd,"switch","-qc","edit-b");
  change(cwd,"docs/base.md","modified original\n");commit(cwd,"edit");
  const r=run(cwd,base,"rename-a","edit-b");
  assert.equal(r.status,1);
  assert.ok(r.value.blockers.includes("INDEPENDENT_BRANCH_FILE_COLLISION"));
  assert.ok(r.value.independentFileCollisions[0].paths.includes("docs/base.md"));
});
