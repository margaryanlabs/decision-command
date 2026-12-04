#!/usr/bin/env node
/**
 * VETO Charts: fail-closed, READ-ONLY release ancestry check.
 * Explicitly supplied VETO_LIVE_BASELINE_SHA must refer to the actual
 * successful Render deploy, NOT the Render service's configured Git branch.
 * This script never merges, deploys or claims QA was completed.
 */
import {spawnSync} from 'node:child_process';

const shaPattern=/^[a-f0-9]{40}$/i;
const cwd=process.cwd();
function git(...args){
  return spawnSync('git',args,{cwd,encoding:'utf8',timeout:5000,maxBuffer:2048*1024});
}
function output(payload,exitCode){
  process.stdout.write(JSON.stringify(payload)+'\n');
  process.exitCode=exitCode;
}
const deployed=(process.env.VETO_LIVE_BASELINE_SHA||'').trim();
let candidate=(process.env.VETO_RELEASE_CANDIDATE_SHA||'').trim();
if(!candidate){
  const run=git('rev-parse','HEAD');
  candidate=run.status===0?run.stdout.trim():'';
}
if(!shaPattern.test(deployed)||!shaPattern.test(candidate)){
  output({decision:'INVALID_INPUT',reason:'EXACT_LIVE_AND_CANDIDATE_SHAS_REQUIRED'},2);
}else if([deployed,candidate].some(sha=>git('cat-file','-e',sha+'^{commit}').status!==0)){
  output({decision:'INVALID_INPUT',reason:'SHA_NOT_A_LOCAL_GIT_COMMIT'},2);
}else{
  const result=git('merge-base','--is-ancestor',deployed,candidate);
  if(result.status!==0&&result.status!==1){
    output({decision:'INVALID_INPUT',reason:'GIT_ANCESTRY_CHECK_FAILED'},2);
  }else{
    const forward=git('rev-list','--count',deployed+'..'+candidate);
    const backward=git('rev-list','--count',candidate+'..'+deployed);
    if(forward.status!==0||backward.status!==0){
      output({decision:'INVALID_INPUT',reason:'GIT_HISTORY_COUNT_FAILED'},2);
    }else{
      const ahead=Number(forward.stdout.trim()),behind=Number(backward.stdout.trim());
      const basedOnLive=result.status===0;
      output({
        decision:basedOnLive?'REVIEW_REQUIRED':'BLOCKED',
        reason:basedOnLive?'ANCESTRY_ONLY_NOT_QA':'LIVE_DEPLOY_SHA_NOT_ANCESTOR',
        deployedSha:deployed,candidateSha:candidate,
        commitsAhead:ahead,commitsBehind:behind,
        qaCertified:false,productionApproved:false,
      },basedOnLive?0:1);
    }
  }
}
