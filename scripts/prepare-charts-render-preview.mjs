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
// Isolated Market Remembers V29 review under /market-remembers-v29/.
// No changes to VETO Charts root, its bundles, legal routes or market feeds.
const v29Source = new URL("../market-remembers-v29/", import.meta.url);
const v29Target = new URL("market-remembers-v29/", output);
await cp(v29Source, v29Target, { recursive: true });
const v29Manifest = JSON.parse(await readFile(new URL("release.json", v29Target), "utf8"));
assert.equal(v29Manifest.version, "29.0.0");
const v29Entry = await readFile(new URL("worlds/index.html", v29Target), "utf8");
assert.match(v29Entry, /v29-universe-experience\.css\?v=29\.0/);
console.log("  separate preview route: /market-remembers-v29/");

// V30 is a separate cinematic successor, not a replacement for V29.
const v30Source = new URL("../market-remembers-v30/", import.meta.url);
const v30Target = new URL("market-remembers-v30/", output);
await cp(v30Source, v30Target, { recursive: true });
const v30Manifest = JSON.parse(await readFile(new URL("release.json", v30Target), "utf8"));
assert.equal(v30Manifest.version, "30.0.0");
const v30Entry = await readFile(new URL("worlds/index.html", v30Target), "utf8");
assert.match(v30Entry, /v30-cosmic-atmosphere\.js\?v=30\.0/);
assert.match(v30Entry, /v30-cosmic-atmosphere\.css\?v=30\.0/);
assert.ok((await stat(new URL("worlds/v10/v30-cosmic-atmosphere.js", v30Target))).size > 8000);
console.log("  separate cinematic preview route: /market-remembers-v30/");

console.log("VETO Charts V45 Review-ready artifact:");
console.log("  publishPath: dist/charts-review");
console.log("  root: /");
for (const path of publicPaths) console.log("  route: /" + path + "/");
console.log("  source: exact React charts plus bilingual legal routes; no mock market feed");
