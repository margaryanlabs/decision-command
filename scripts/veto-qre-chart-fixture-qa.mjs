import assert from "node:assert/strict";
import { readFileSync, statSync, mkdirSync, copyFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const sha=process.env.RENDER_GIT_COMMIT;
assert.match(sha??"",/^[a-f0-9]{40}$/);
const git=spawnSync("git",["rev-parse","HEAD"],{encoding:"utf8"});
assert.equal(git.status,0);assert.equal(git.stdout.trim(),sha);
const evidence="dist/chart-workstation-evidence";
const result=spawnSync(process.execPath,["tests/veto-chart-workstation-browser.mjs"],{
 env:{...process.env,VETO_FINAL_RECOVERY_ONLY:"1",VETO_FINAL_RECOVERY_FIXTURE_ONLY:"1",VETO_COPILOT_BROWSER_ONLY:"0"},
 stdio:"inherit",timeout:1800000
});
assert.equal(result.status,0,"Chart recovery browser run failed or timed out");
const rows=JSON.parse(readFileSync(join(evidence,"workstation-browser.json"),"utf8"));
const profiles=["cover","mobile360","mobile375","mobile390","mobile393","mobile414","mobile430","tablet600","tablet700","foldOpen","foldLandscape","desktop1024","desktop1280","desktop1440","desktop1920","desktop2560"];
const names=["vertical free pan and AutoScale","horizontal free pan","QRE-005 price-axis horizontal drift preserves AutoScale","highlight modes preserve observed candles","Clean Smart Pro and market search","Multi-Chart 1/2/4 and secondary plot","AutoAnalysis context and single selected candle readout","desktop unhandled runtime errors","independent vertical touch pinch"];
assert.equal(rows.length,78);
assert.ok(rows.every(row=>row.status==="PASS"&&row.source==="fixture"&&row.physicalDevice===false));
for(const name of names)assert.equal(rows.filter(row=>row.name===name).length,1,name);
for(const device of profiles)for(const lang of ["en","ru"])for(const theme of ["dark","light"])
 assert.equal(rows.filter(row=>row.name==="responsive theme/language"&&row.device===device&&row.lang===lang&&row.theme===theme).length,1);
for(const device of ["cover","foldOpen","desktop1440"])assert.equal(rows.filter(row=>row.name==="QRE extended 8H drawing journey"&&row.device===device).length,1,device);
for(const layout of [1,4])assert.equal(rows.filter(row=>row.name==="QRE frame cadence"&&row.layout===layout&&row.measurement?.gestures===5&&row.performanceAcceptance==="MEASURED_NOT_GRADED").length,1);
const captures=["qre-perf-fold-1","qre-perf-fold-4","qre005-candidate-axis-before","qre005-candidate-axis-after-horizontal","qre008-cover-8h","qre008-foldOpen-8h","qre008-desktop1440-8h"];
for(const device of ["cover","foldOpen","desktop1440"])for(const lang of ["en","ru"])for(const theme of ["dark","light"])captures.push(device+"-"+lang+"-"+theme);
const destination=process.argv[2];
assert.ok(destination,"QA evidence destination required");
mkdirSync(destination,{recursive:true});
for(const name of captures){
 const file=name+".png",src=join(evidence,file),size=statSync(src).size;
 assert.ok(size>1000&&size<8*1024*1024,"Unexpected screenshot size");
 const bytes=readFileSync(src);
 assert.equal(bytes.subarray(0,8).toString("hex"),"89504e470d0a1a0a");
 copyFileSync(src,join(destination,file));
}
const receipt={sha,source:"synthetic_fixture",passed:rows.length,expected:78,physicalDeviceAcceptance:"NOT_RUN",realMarketAcceptance:"NOT_RUN",ownerAcceptance:"NOT_RUN",commercialRelease:"HOLD",captures:captures.map(name=>name+".png"),rows};
writeFileSync(join(destination,"receipt.json"),JSON.stringify(receipt,null,2)+"\n");
console.log("QRE_CHART_FIXTURE_PASS "+JSON.stringify({sha,passed:rows.length,expected:78,captures:captures.length,commercialRelease:"HOLD"}));
