import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
const gate=fileURLToPath(new URL('../scripts/veto-charts-release-lineage-gate.mjs',import.meta.url));
function git(cwd,...args){return execFileSync('git',args,{cwd,encoding:'utf8'}).trim()}
function fixture(t){
  const cwd=mkdtempSync(join(tmpdir(),'veto-release-lineage-'));
  t.after(()=>rmSync(cwd,{recursive:true,force:true}));
  git(cwd,'init','-q','-b','main');
  git(cwd,'config','user.email','ci@example.invalid');
  git(cwd,'config','user.name','VETO QA');
  let i=0;
  function commit(name){writeFileSync(join(cwd,'sample.txt'),String(++i)+':'+name+'\n');git(cwd,'add','sample.txt');git(cwd,'commit','-qm',name);return git(cwd,'rev-parse','HEAD')}
  const base=commit('live');
  return {cwd,base,commit};
}
function run(cwd,deployed,candidate){
  const out=spawnSync(process.execPath,[gate],{
    cwd,encoding:'utf8',
    env:{...process.env,VETO_LIVE_BASELINE_SHA:deployed,VETO_RELEASE_CANDIDATE_SHA:candidate},
  });
  return {exit:out.status,payload:JSON.parse(out.stdout),stderr:out.stderr};
}
test('current successful Render deployed SHA must be an ancestor, never just a branch name',t=>{
  const {cwd,base,commit}=fixture(t);
  const candidate=commit('proposed');
  const r=run(cwd,base,candidate);
  assert.equal(r.exit,0);
  assert.equal(r.payload.decision,'REVIEW_REQUIRED');
  assert.equal(r.payload.reason,'ANCESTRY_ONLY_NOT_QA');
  assert.equal(r.payload.qaCertified,false);
  assert.equal(r.payload.productionApproved,false);
  assert.equal(r.payload.commitsAhead,1);
  assert.equal(r.payload.commitsBehind,0);
});
test('independent development line that omits deployed history is blocked',t=>{
  const {cwd,base,commit}=fixture(t);
  git(cwd,'switch','-qc','production');
  const deployed=commit('live-after-base');
  git(cwd,'switch','-q','main');
  git(cwd,'switch','-qc','candidate');
  const candidate=commit('candidate-after-base');
  const r=run(cwd,deployed,candidate);
  assert.equal(r.exit,1);
  assert.equal(r.payload.reason,'LIVE_DEPLOY_SHA_NOT_ANCESTOR');
  assert.equal(r.payload.commitsAhead,1);
  assert.equal(r.payload.commitsBehind,1);
  assert.notEqual(deployed,base);
});
test('even an unchanged deployed SHA is not certified production-ready',t=>{
  const {cwd,base}=fixture(t);
  const r=run(cwd,base,base);
  assert.equal(r.exit,0);
  assert.equal(r.payload.decision,'REVIEW_REQUIRED');
  assert.equal(r.payload.qaCertified,false);
  assert.equal(r.payload.productionApproved,false);
});
test('no baseline or short SHA cannot accidentally pass',t=>{
  const {cwd,base}=fixture(t);
  for(const bad of ['',base.slice(0,9),'not-a-sha']){
    const r=run(cwd,bad,base);
    assert.equal(r.exit,2);
    assert.equal(r.payload.decision,'INVALID_INPUT');
  }
});
test('nonexistent 40-char commit is not a trusted release baseline',t=>{
  const {cwd,base}=fixture(t);
  const r=run(cwd,'f'.repeat(40),base);
  assert.equal(r.exit,2);
  assert.equal(r.payload.reason,'SHA_NOT_A_LOCAL_GIT_COMMIT');
});
