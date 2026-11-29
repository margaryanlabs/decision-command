import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {mkdir,readFile,readdir,copyFile,writeFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";

// Only the already-authorized isolated Render QA service runs this gate
// automatically. No other deployment or CI workflow changes its behavior.
const admitted=process.env.RENDER_SERVICE_ID==="srv-dc5af88u01pc7381jnhg"||
 process.env.RENDER_SERVICE_NAME==="veto-chart-master-qa-20261128"||
 process.env.VETO_FINAL_BROWSER_GATE==="1";
if(!admitted){console.log("Final recovery browser gate not requested in this environment.");process.exit(0);}
const root=fileURLToPath(new URL("../",import.meta.url));
const sha=spawnSync("git",["rev-parse","HEAD"],{cwd:root,encoding:"utf8"}).stdout?.trim();
assert.match(sha??"",/^[0-9a-f]{40}$/,"Exact browser candidate SHA required");
if(process.env.RENDER_GIT_COMMIT)assert.equal(sha,process.env.RENDER_GIT_COMMIT);
console.log("FINAL_QA_SHA "+sha);
function run(args,env,timeout){
 const result=spawnSync(process.execPath,args,{cwd:root,env:{...process.env,...env},stdio:"inherit",timeout});
 if(result.error)console.error("FINAL_QA_PROCESS "+result.error.message);
 return result.status===0&&!result.error;
}
assert.ok(run(["node_modules/playwright/cli.js","install","chromium","--only-shell"],{},180_000),"Chromium installation failed");
const success=run(["tests/veto-chart-workstation-browser.mjs"],{VETO_FINAL_RECOVERY_ONLY:"1"},600_000);
const output=new URL("../dist/chart-workstation-evidence/",import.meta.url);
let rows=[];
try{rows=JSON.parse(await readFile(new URL("workstation-browser.json",output),"utf8"));}catch(error){console.error("FINAL_QA_RECEIPT "+String(error));}
const matrix=rows.filter(r=>r.name==="responsive theme/language");
const matrixKeys=new Set(matrix.map(r=>[r.device,r.lang,r.theme].join(":")));
const summary={sha,engine:"chromium",physicalDevice:false,expectedMatrix:64,matrixRecorded:matrixKeys.size,matrixPassed:matrix.filter(r=>r.status==="PASS").length,passed:rows.filter(r=>r.status==="PASS").length,failed:rows.filter(r=>r.status==="FAIL").length,rows};
console.log("FINAL_QA_SUMMARY "+JSON.stringify(summary));
assert.ok(success&&rows.length&&matrixKeys.size===64&&matrix.every(r=>r.status==="PASS")&&!summary.failed,"Final browser gate failed or incomplete; retain the previous published artifact");
const target=new URL("../dist/charts-review/qa-evidence/",import.meta.url);
await mkdir(target,{recursive:true});
await writeFile(new URL("final-integration.json",target),JSON.stringify(summary,null,2));
for(const file of await readdir(output))if(/^(cover|foldOpen|desktop1440)-(en|ru)-(dark|light)\.png$/.test(file))await copyFile(new URL(file,output),new URL(file,target));
console.log("FINAL_QA_PASS "+sha);
