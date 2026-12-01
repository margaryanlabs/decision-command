import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {writeFileSync,mkdirSync,readFileSync,rmSync} from "node:fs";
import assert from "node:assert/strict";

const root=fileURLToPath(new URL("../",import.meta.url));
const sha=spawnSync("git",["rev-parse","HEAD"],{cwd:root,encoding:"utf8"}).stdout?.trim();
assert.match(sha??"",/^[0-9a-f]{40}$/,"Exact Git checkout required");
if(process.env.RENDER_GIT_COMMIT)assert.equal(sha,process.env.RENDER_GIT_COMMIT);
const browser=process.argv.includes("--browser");
const full=browser||process.argv.includes("--full");
const stages=[];
function run(name,command,args,env={},timeout=600000){
 const result=spawnSync(command,args,{cwd:root,env:{...process.env,...env},stdio:"inherit",timeout});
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
 "tests/veto-copilot-observer.test.mjs",
 "tests/veto-copilot-market-events.test.mjs",
 "tests/veto-copilot-watch-intent.test.mjs",
 "tests/veto-copilot-sentinel-handoff.test.mjs",
 "tests/veto-copilot-hypothesis-watch.test.mjs",
 "tests/veto-copilot-sentinel-management.test.mjs",
 "tests/veto-copilot-inbox.test.mjs",
 "tests/veto-copilot-drawing.test.mjs",
 "tests/veto-copilot-blind-spots.test.mjs",
 "tests/veto-copilot-risk-guardian.test.mjs",
 "tests/veto-copilot-risk-guardian-integration.test.mjs",
 "tests/veto-copilot-scenario-comparison.test.mjs",
 "tests/veto-copilot-research-session.test.mjs",
 "tests/veto-copilot-decision-report.test.mjs",
 "tests/veto-copilot-eye-context.test.mjs",
 "tests/veto-copilot-historical.test.mjs",
 "tests/veto-copilot-historical-integration.test.mjs",
 "tests/veto-copilot-strategy-review.test.mjs",
 "tests/veto-copilot-strategy-integration.test.mjs",
 "tests/veto-copilot-council-archive.test.mjs",
];
const passed=run("copilot_node_tests",process.execPath,["--experimental-strip-types","--test",...tests]);
const benchmarkPassed=run("copilot_contract_benchmark",process.execPath,["scripts/veto-copilot-benchmark.mjs"]);
let buildPassed=false;
if(full&&passed&&benchmarkPassed){
 const charts=run("charts_typecheck","npm",["run","typecheck:charts"]);
 const app=charts&&run("app_typecheck","npm",["run","typecheck"]);
 if(app)buildPassed=run("isolated_review_build","npm",["run","build:chart-owner-preview"],{VITE_VETO_COPILOT_REVIEW:"true"});
}
let browserStatus=browser?"BLOCKED":"NOT_RUN",browserReceipt=null;
if(browser&&buildPassed){
 const target=new URL("../dist/chart-workstation-evidence/copilot-browser.json",import.meta.url);
 rmSync(target,{force:true});
 const installed=run("chromium_install",process.execPath,["node_modules/playwright/cli.js","install","chromium","--only-shell"],{},180000);
 if(installed){
  const ok=run("copilot_chromium_matrix",process.execPath,["tests/veto-chart-workstation-browser.mjs"],{VETO_COPILOT_BROWSER_ONLY:"1"},1800000);
  try{browserReceipt=JSON.parse(readFileSync(target,"utf8"));}catch{}
  const combinations=new Set(browserReceipt?.rows?.map(r=>[r.width,r.lang,r.theme].join(":"))??[]);
  browserStatus=ok&&browserReceipt?.expected===56&&browserReceipt?.passed===56&&browserReceipt?.rows?.length===56&&combinations.size===56&&browserReceipt.rows.every(r=>r.status==="PASS"&&r.source==="synthetic_fixture"&&r.physicalDevice===false)?"PASS":"FAIL";
 }
}
const receipt={sha,node:process.version,stages,contractBenchmark:benchmarkPassed?"PASS":"FAIL",buildStatus:full?(buildPassed?"PASS":"FAIL_OR_BLOCKED"):"NOT_RUN",
 browserAcceptance:browserStatus,browserReceipt,physicalDeviceAcceptance:"NOT_RUN",realApiAcceptance:"NOT_RUN",rlsAcceptance:"NOT_RUN",performanceAcceptance:"NOT_RUN",
 releaseApproved:false};
mkdirSync(new URL("../dist/copilot-qa/",import.meta.url),{recursive:true});
writeFileSync(new URL("../dist/copilot-qa/receipt.json",import.meta.url),JSON.stringify(receipt,null,2)+"\n");
console.log("COPILOT_QA_RECEIPT "+JSON.stringify(receipt));
if(!passed||!benchmarkPassed||(full&&!buildPassed)||(browser&&browserStatus!=="PASS"))process.exitCode=1;
