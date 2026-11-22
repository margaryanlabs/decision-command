import { readFile, mkdir, copyFile, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const typecheck=spawnSync("npm",["run","typecheck:charts"],{
  encoding:"utf8",timeout:180000,maxBuffer:600000,
});
if(typecheck.stdout)process.stdout.write(typecheck.stdout.slice(-6000));
if(typecheck.stderr)process.stderr.write(typecheck.stderr.slice(-2500));
assert.equal(typecheck.status,0,"QA preview branch must pass Charts TypeScript typecheck");
const root=new URL("../dist/helix-nexus-qa/",import.meta.url);
const markup=await readFile(new URL("index.html",root),"utf8");
assert.match(markup,/\/assets\/index-[\w-]+\.js/,"JS bundle required");
const assets=new URL("assets/exchanges/",root);
await mkdir(assets,{recursive:true});
for(const venue of ["binance","bybit","okx","hyperliquid"]) {
  await copyFile(new URL("../public/assets/exchanges/"+venue+".svg",import.meta.url),
                 new URL(venue+".svg",assets));
}
const js=markup.match(/src="(\/assets\/[^"]+\.js)"/)?.[1];
assert.ok(js,"Missing client bundle");
const data=await readFile(new URL("."+js,root),"utf8");
const tokens=["Inside HELIX Intelligence","EXPLORE CORE","DECISION REACTOR","Risk Firewall","BINANCE","HYPERLIQUID"];
for(const token of tokens)assert.ok(data.includes(token),"HELIX QA bundle missing "+token);
// Collect the real Blender-produced assets into the isolated static build.
// Signed downloads never enter Git; the built assets live under the QA domain.
const modelUrl=process.env.HELIX_QA_BLENDER_GLB;
const renderUrl=process.env.HELIX_QA_BLENDER_RENDER;
assert.ok(modelUrl && renderUrl,"Blender GLB+preview inputs required for this QA build");
for(const [url,name,maximum] of [
 [modelUrl,"helix-engine.blb",40_000_000],
 [renderUrl,"helix-engine-preview.png",12_000_000],
]) {
 const saved=name.endsWith(".blb")?"helix-engine.glb":name;
 // Preserve the previously published QA binary. Higgsfield's export URLs
 // expire in ~15m, but our own static QA asset already has stable bytes.
 const stable="https://veto-helix-nexus-pr883-qa.onrender.com/assets/"+saved;
 let response=await fetch(stable,{signal:AbortSignal.timeout(25000)});
 if(!response.ok)response=await fetch(url,{signal:AbortSignal.timeout(25000)});
 assert.ok(response.ok,"No verified HELIX asset could be retrieved: "+saved+" HTTP "+response.status);
 const payload=Buffer.from(await response.arrayBuffer());
 assert.ok(payload.length>10240 && payload.length<maximum,"Unexpected 3D asset size");
 await writeFile(new URL("assets/"+saved,root),payload);
 if(saved.endsWith(".glb")){
   assert.equal(payload.toString("ascii",0,4),"glTF","Expected valid GLB header");
 }
 console.log("Published protected Blender asset "+saved+" bytes="+payload.length);
}
console.log("HELIX Nexus isolated review built; no app accounts, trades, billings, tokens or API calls.");
console.log("Render publishPath=dist/helix-nexus-qa");
