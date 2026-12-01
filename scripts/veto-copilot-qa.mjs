import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {writeFileSync,mkdirSync} from "node:fs";
import assert from "node:assert/strict";

const root=fileURLToPath(new URL("../",import.meta.url));
const sha=spawnSync("git",["rev-parse","HEAD"],{cwd:root,encoding:"utf8"}).stdout?.trim();
assert.match(sha??"",/^[0-9a-f]{40}$/,"Exact Git checkout required");
if(process.env.RENDER_GIT_COMMIT)assert.equal(sha,process.env.RENDER_GIT_COMMIT);
const full=process.argv.includes("--full");
const stages=[];
function run(name,command,args,env={}){
 const result=spawnSync(command,args,{cwd:root,env:{...process.env,...env},stdio:"inherit",timeout:600000});
 const status=result.status===0&&!result.error?"PASS":"FAIL";
 stages.push({name,status,exit:result.status,signal:result.signal,error:result.error?.message??null});
 return status==="PASS";
}
const tests=[
 "tests/veto-copilot-context-session.test.mjs",
 "tests/veto-copilot-chart-context.test.mjs",
 "tests/veto-copilot-action-approval.test.mjs",
 "tests/veto-copilot-modes-contract.test.mjs",
 "tests/veto-copilot-point-contract.test.mjs",
 "tests/veto-copilot-action-ui-contract.test.mjs",
];
const passed=run("copilot_node_tests",process.execPath,["--test",...tests]);
let buildPassed=false;
if(full&&passed){
 const charts=run("charts_typecheck","npm",["run","typecheck:charts"]);
 const app=charts&&run("app_typecheck","npm",["run","typecheck"]);
 if(app)buildPassed=run("isolated_review_build","npm",["run","build:chart-owner-preview"],{VITE_VETO_COPILOT_REVIEW:"true"});
}
const receipt={sha,node:process.version,stages,buildStatus:full?(buildPassed?"PASS":"FAIL_OR_BLOCKED"):"NOT_RUN",
 browserAcceptance:"NOT_RUN",physicalDeviceAcceptance:"NOT_RUN",realApiAcceptance:"NOT_RUN",rlsAcceptance:"NOT_RUN",performanceAcceptance:"NOT_RUN",
 releaseApproved:false};
mkdirSync(new URL("../dist/copilot-qa/",import.meta.url),{recursive:true});
writeFileSync(new URL("../dist/copilot-qa/receipt.json",import.meta.url),JSON.stringify(receipt,null,2)+"\n");
console.log("COPILOT_QA_RECEIPT "+JSON.stringify(receipt));
if(!passed||(full&&!buildPassed))process.exitCode=1;
