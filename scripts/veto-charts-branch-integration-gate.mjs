#!/usr/bin/env node
/**
 * VETO Charts read-only multi-branch integration gate.
 *
 * A mergeable Git tree is not sufficient proof of compatibility.
 * This gate refuses a release candidate when any proposed branch is not
 * descended from the exact deployed base, changes the same file as another
 * independent branch, or touches a high-risk contract requiring manual QA.
 *
 * Usage:
 *   node scripts/veto-charts-branch-integration-gate.mjs \
 *     --base <deployed-40-character-SHA> --heads <ref-A> <ref-B> [...]
 *
 * This script NEVER changes Git refs, files, services, DNS or databases.
 * It does not replace typecheck, tests, source-data QA or owner A/B QA.
 */
import {spawnSync} from "node:child_process";

const MAX_OUTPUT=4*1024*1024;
const refSafe=/^[a-zA-Z0-9][a-zA-Z0-9_./-]{0,179}$/;
const shaSafe=/^[0-9a-f]{40}$/i;
function git(args,accepted=[0]){
  const result=spawnSync("git",args,{
    encoding:"utf8",maxBuffer:MAX_OUTPUT,windowsHide:true,
  });
  if(result.error || !accepted.includes(result.status)){
    throw Error("GIT_CHECK_FAILED "+args[0]+" (status "+String(result.status)+")");
  }
  return result;
}
function commit(ref){
  if(!refSafe.test(ref)||ref.includes("..")||ref.includes("@{")||
     ref.startsWith("-")||ref.endsWith("/")||ref.includes("//"))
    throw Error("INVALID_GIT_REF");
  const value=git(["rev-parse","--verify",ref+"^{commit}"]).stdout.trim();
  if(!shaSafe.test(value))throw Error("UNRESOLVED_COMMIT");
  return value.toLowerCase();
}
function ancestor(parent,child){
  return git(["merge-base","--is-ancestor",parent,child],[0,1]).status===0;
}
function changes(base,head){
  const result=git(["diff","--no-renames","--name-only","--diff-filter=ACDMRT","-z",
    base+"..."+head]);
  return result.stdout.split("\0").filter(Boolean).sort();
}
function highRisk(path){
  return /^supabase\/migrations\/|^src\/lib\/.*(?:auth|billing|payment|paper).*\.server\.|^src\/routes\/api\.|^src\/data\/market\/|^src\/domain\/.*(?:paper|risk|trade)|^src\/components\/charts\/veto-charts-experience\.tsx$|^(?:package(?:-lock)?\.json|render\.yaml)$|^\.github\/workflows\//.test(path);
}
function parse(argv){
  const index=argv.indexOf("--base");
  const headsIndex=argv.indexOf("--heads");
  if(index<0||headsIndex<0||index+1>=argv.length||
     headsIndex+1>=argv.length||index+1===headsIndex)
    throw Error("USAGE: --base <exact deployed commit SHA> --heads <ref1> <ref2> ...");
  const base=argv[index+1];
  const heads=argv.slice(headsIndex+1);
  if(!shaSafe.test(base)||heads.length<2||heads.length>12||
     heads.some(h=>h.startsWith("--"))||new Set(heads).size!==heads.length)
    throw Error("INVALID_ARGUMENTS: exact 40-character base and 2-12 distinct refs required");
  return {base:base.toLowerCase(),heads};
}
function audit(base,heads){
  const baseline=commit(base);
  if(baseline!==base)throw Error("BASE_SHA_NOT_EXACT");
  const branches=heads.map(ref=>{
    const head=commit(ref);
    const containsBase=ancestor(baseline,head);
    const paths=changes(baseline,head);
    return {ref,sha:head,containsBase,changedFiles:paths.length,paths};
  });
  const overlaps=[];
  for(let i=0;i<branches.length;i++){
    for(let j=i+1;j<branches.length;j++){
      const a=branches[i],b=branches[j];
      // Do not mistake an intentionally stacked branch for an independent
      // concurrent modification (its shared history is already inherited).
      if(ancestor(a.sha,b.sha)||ancestor(b.sha,a.sha))continue;
      const shared=a.paths.filter(path=>b.paths.includes(path));
      if(shared.length)overlaps.push({left:a.ref,right:b.ref,paths:shared});
    }
  }
  const risky=branches.map(b=>({
    ref:b.ref,paths:b.paths.filter(highRisk),
  })).filter(x=>x.paths.length);
  const stale=branches.filter(b=>!b.containsBase).map(b=>b.ref);
  const blockers=[];
  if(stale.length)blockers.push("BRANCH_NOT_DESCENDED_FROM_DEPLOYED_BASE");
  if(overlaps.length)blockers.push("INDEPENDENT_BRANCH_FILE_COLLISION");
  if(risky.length)blockers.push("SENSITIVE_CHANGE_REQUIRES_MANUAL_REVIEW");
  // No pass if a proposed branch makes no changes at all: this frequently
  // indicates a wrong ref or a stale branch accidentally selected for release.
  if(branches.some(b=>b.changedFiles===0))
    blockers.push("EMPTY_OR_ALREADY_INCORPORATED_BRANCH");
  return {
    product:"VETO_CHARTS",kind:"READ_ONLY_BRANCH_INTEGRATION_GATE_V1",
    deployedBaseSha:baseline,
    refs:branches.map(({ref,sha,containsBase,changedFiles})=>({
      ref,sha,containsBase,changedFiles,
    })),
    staleBranches:stale,independentFileCollisions:overlaps,
    highRiskChanges:risky,blockers,decision:blockers.length?"BLOCKED":"REVIEW_REQUIRED",
    notice:"This gate never certifies runtime correctness or production readiness.",
  };
}
try{
  const {base,heads}=parse(process.argv.slice(2));
  const result=audit(base,heads);
  console.log(JSON.stringify(result,null,2));
  if(result.blockers.length)process.exitCode=1;
}catch(error){
  // Intentionally do not print arbitrary Git output, environment variables,
  // remote URLs or secrets.
  console.error("VETO_CHARTS_INTEGRATION_GATE_ERROR:",
    error instanceof Error?error.message:"UNKNOWN_ERROR");
  process.exitCode=2;
}
