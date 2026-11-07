import assert from "node:assert/strict";
import { copyFile, cp, mkdir, readFile, readdir, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";

// An isolated V10 React/Vite artifact. This command does not build/deploy the
// authenticated VETO app, alter its routes, or require a Nitro service.
const output = new URL("../dist/charts-review/", import.meta.url);
const index = new URL("index.html", output);
const publicPaths = ["veto-charts", "terms", "privacy", "risk-disclosure", "support"];
const html = await readFile(index, "utf8");
assert.match(html, /<div id="root"><\/div>/);
assert.match(html, /\/assets\/[^" ]+\.js/);
const buildScript = html.match(/src="(\/assets\/[^"]+\.js)"/);
assert.ok(buildScript, "V10 preview must include a Vite JS entrypoint");
const asset = new URL("." + buildScript[1], output);
assert.ok((await stat(asset)).isFile(), "Preview entrypoint not found in built output");
// Prevent a wrong Render branch or a screenshot-only static gallery from
// passing the same publish step as the actual React charting workspace.
// Vite may split implementation into multiple chunks, so scan built JS
// files rather than assuming all application code lives in the entry chunk.
const assetsDir = new URL("assets/", output);
const jsFiles = (await readdir(assetsDir)).filter((name) => name.endsWith(".js"));
assert.ok(jsFiles.length, "V10 review has no built JavaScript modules");
const modules = await Promise.all(jsFiles.map((name) =>
  readFile(new URL("assets/" + name, output), "utf8"),
));
const bundle = modules.join("\n");
for (const marker of ["v10-chart", "v10-event-study", "v10-event-comparison", "candleSnapshot"]) {
  assert.ok(bundle.includes(marker),
    "V10 interactive bundle is missing required feature: " + marker);
}
for (const path of publicPaths) {
  const dir = new URL(path + "/", output);
  await mkdir(dir, { recursive: true });
  await copyFile(index, new URL("index.html", dir));
}
// Additive Market Remembers V36 review. Charts assets/entrypoints remain untouched.
const marketSource = new URL("../market-remembers-v36-review/", import.meta.url);
const marketVersion = JSON.parse(await readFile(new URL("release.json",marketSource),"utf8"));
assert.equal(marketVersion.version,"36.0.0");
assert.equal(marketVersion.sourceCommit,"e5e21667b74f61d7abf9e1436bccf7b4fdf6230f");
for(const asset of ["index.html","universe.html","cosmos/universe-hub.js","worlds/index.html",
 "worlds/v10/v26-four-planets.js","worlds/v10/v32-unified-world-shell.js","worlds/v10/v35-camera-director.js",
 "worlds/v10/fonts/inter-latin-wght-normal.woff2"]){
 assert.ok((await stat(new URL(asset,marketSource))).isFile(),"Market V36 missing "+asset);
}
await cp(marketSource,new URL("market-remembers-v36/",output),{recursive:true,force:true});
const copiedVersion=JSON.parse(await readFile(new URL("market-remembers-v36/release.json",output),"utf8"));
assert.equal(copiedVersion.sourceCommit,marketVersion.sourceCommit);
console.log("Market Remembers V36: /market-remembers-v36/worlds/?cosmos=1");

// Add V37 as a NEW route; preserve V36 and the VETO Charts entrypoint.
const market37Source=new URL("../market-remembers-v37-review/",import.meta.url);
const market37=JSON.parse(await readFile(new URL("release.json",market37Source),"utf8"));
assert.equal(market37.version,"37.0.0");
assert.equal(market37.sourceCommit,"c1e1081a67704e8d0743220385f7b94e02c17cf5");
for(const asset of ["index.html","universe.html","cosmos/universe-hub.js","worlds/index.html",
 "worlds/v10/market-history-modes.js","worlds/v10/people-mirror-shaders.js",
 "worlds/v10/v37-one-universe.js","worlds/v10/v37-one-universe.css",
 "worlds/v10/v26-world-chambers.js","worlds/v10/fonts/inter-cyrillic-wght-normal.woff2"]){
 assert.ok((await stat(new URL(asset,market37Source))).isFile(),"Market V37 missing "+asset);
}
await cp(market37Source,new URL("market-remembers-v37/",output),{recursive:true,force:true});
const published37=JSON.parse(await readFile(new URL("market-remembers-v37/release.json",output),"utf8"));
assert.equal(published37.sourceCommit,market37.sourceCommit);
console.log("Market Remembers V37: /market-remembers-v37/worlds/?cosmos=1");

// Additive Market Remembers V38 physical WebGL continuity: preserve V36,
// V37 and all VETO Charts features/routes unchanged.
const market38Source=new URL("../market-remembers-v38-review/",import.meta.url);
const market38=JSON.parse(await readFile(new URL("release.json",market38Source),"utf8"));
assert.equal(market38.version,"38.0.0");
assert.equal(market38.sourceCommit,"18e7cf6282ebd888901c2582b4929fc454ba6c5e");
for(const asset of ["index.html","universe.html","cosmos/universe-hub.js","worlds/index.html",
 "worlds/v10/v26-four-planets.js","worlds/v10/v26-world-chambers.js",
 "worlds/v10/v37-one-universe.js","worlds/v10/v38-living-planet-interiors.css",
 "worlds/v10/fonts/inter-cyrillic-wght-normal.woff2"]){
 assert.ok((await stat(new URL(asset,market38Source))).isFile(),"Market V38 missing "+asset);
}
await cp(market38Source,new URL("market-remembers-v38/",output),{recursive:true,force:true});
const published38=JSON.parse(await readFile(new URL("market-remembers-v38/release.json",output),"utf8"));
assert.equal(published38.sourceCommit,market38.sourceCommit);
console.log("Market Remembers V38: /market-remembers-v38/worlds/?cosmos=1");

console.log("VETO Charts V45 Review-ready artifact:");
console.log("  publishPath: dist/charts-review");
console.log("  root: /");
for (const path of publicPaths) console.log("  route: /" + path + "/");
console.log("  source: exact React charts plus bilingual legal routes; no mock market feed");
