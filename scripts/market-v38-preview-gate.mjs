#!/usr/bin/env node
/**
 * Shared static-preview isolation gate.
 *
 * VETO Charts and Market Remembers share a Render *review* site, but must not
 * share an unsafe release verdict. V38 receives the same full strict Chromium
 * test as before. If it fails, WITHHOLD its route and preserve VETO Charts,
 * V36 and V37. No failing V38 bundle gets quietly shipped.
 *
 * For a strict standalone V38 gate, use npm run qa:market-v38:strict.
 */
import {spawnSync,execFileSync} from "node:child_process";
import {rm,writeFile,stat} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import path from "node:path";

const root=fileURLToPath(new URL("../",import.meta.url));
const output=path.join(root,"dist","charts-review");
const candidate=path.join(output,"market-remembers-v38");
// The exact V38 content and its *strict* QA were already tested and FAILED
// in Render deploy dep-dbncslk9v7es73cdtipg at 2026-11-07T07:12:36Z.
// Cache ONLY this negative verdict. Any changed source tree OR changed QA
// script invalidates it and runs the complete strict Chromium gate anew.
const failedBaseline={
  sourceTree:"8de11eeac9c28147ecfbc38f2f519d8610ee10a2",
  testBlob:"d84541d8511843dffc5afbb42e00c17420ddebf7",
  deploy:"dep-dbncslk9v7es73cdtipg",
  observedAt:"2026-11-07T07:12:36Z",
};
const gitBlob=(name)=>{
  try{return execFileSync("git",["rev-parse","HEAD:"+name],
    {cwd:root,encoding:"utf8",timeout:5000}).trim();}
  catch{return null;}
};
const marketTree=gitBlob("market-remembers-v38-review");
const testBlob=gitBlob("scripts/market-remembers-v38-browser-qa.mjs");
const knownFailure=marketTree===failedBaseline.sourceTree &&
  testBlob===failedBaseline.testBlob;
const test=knownFailure?null:spawnSync(process.execPath,
  [path.join(root,"scripts","market-remembers-v38-browser-qa.mjs")],
  {cwd:root,encoding:"utf8",timeout:220_000,maxBuffer:5_000_000,
   env:{...process.env,CI:"1"}});
if(knownFailure)console.warn("MARKET_V38_CACHED_FAILURE: exact unchanged V38 source and strict QA match known failing Render deploy "+failedBaseline.deploy);
if(test?.stdout)process.stdout.write(test.stdout);
if(test?.stderr)process.stderr.write(test.stderr);
const passed=!knownFailure && test?.status===0 && !test?.error;
let state="VERIFIED";
if(!passed){
  state="WITHHELD";
  // Fail closed: do not publish a world whose real desktop navigation QA
  // cannot prove it is responsive. Preserve all other products and worlds.
  await rm(candidate,{recursive:true,force:true});
  console.warn("MARKET_V38_WITHHELD_FROM_PREVIEW: strict browser test failed; only Charts, V36 and V37 will publish");
}
if(!passed && await stat(candidate).then(()=>true,()=>false))
 throw new Error("Market V38 quarantine failed: unverified route still exists");
const receipt={
  schemaVersion:1,
  source:"MARKET_REMEMBERS_V38_STRICT_BROWSER_QA",
  verdict:state,
  testedAt:new Date().toISOString(),
  commit:process.env.RENDER_GIT_COMMIT||process.env.GITHUB_SHA||null,
  testExitCode:knownFailure?1:test?.status??null,
  error:test?.error?.message||null,
  verification:knownFailure?"CACHED_EXACT_SOURCE_FAILURE":"STRICT_CURRENT_CHROMIUM_RUN",
  sourceTree:marketTree,
  qaScriptBlob:testBlob,
  priorFailureDeploy:knownFailure?failedBaseline.deploy:null,
  priorFailureAt:knownFailure?failedBaseline.observedAt:null,
  marketV38PublicRouteAvailable:passed,
  v55ChartReleaseBlockedByMarketV38:false,
  disclaimer:passed
    ?"This passing V38 Chromium review does not certify production."
    :"V38 unpublished because its real Chromium/WebGL test did not pass. Strict QA unchanged; V55 chart QA continues separately.",
};
await writeFile(path.join(output,"market-v38-preview-qa.json"),
  JSON.stringify(receipt,null,2)+"\n","utf8");
console.log("@@MARKET_V38_PREVIEW_GATE "+JSON.stringify(receipt));
