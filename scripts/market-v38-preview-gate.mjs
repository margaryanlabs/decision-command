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
import {spawnSync} from "node:child_process";
import {rm,writeFile,stat} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import path from "node:path";

const root=fileURLToPath(new URL("../",import.meta.url));
const output=path.join(root,"dist","charts-review");
const candidate=path.join(output,"market-remembers-v38");
const test=spawnSync(process.execPath,
  [path.join(root,"scripts","market-remembers-v38-browser-qa.mjs")],
  {cwd:root,encoding:"utf8",timeout:220_000,maxBuffer:5_000_000,
   env:{...process.env,CI:"1"}});
if(test.stdout)process.stdout.write(test.stdout);
if(test.stderr)process.stderr.write(test.stderr);
const passed=test.status===0 && !test.error;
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
  testExitCode:test.status,
  error:test.error?.message||null,
  marketV38PublicRouteAvailable:passed,
  v55ChartReleaseBlockedByMarketV38:false,
  disclaimer:passed
    ?"This passing V38 Chromium review does not certify production."
    :"V38 unpublished because its real Chromium/WebGL test did not pass. Strict QA unchanged; V55 chart QA continues separately.",
};
await writeFile(path.join(output,"market-v38-preview-qa.json"),
  JSON.stringify(receipt,null,2)+"\n","utf8");
console.log("@@MARKET_V38_PREVIEW_GATE "+JSON.stringify(receipt));
