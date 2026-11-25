import assert from "node:assert/strict";
import { copyFile, mkdir, readFile, readdir, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";

// An isolated V10 React/Vite artifact. This command does not build/deploy the
// authenticated VETO app, alter its routes, or require a Nitro service.
const output = new URL("../dist/charts-review/", import.meta.url);
const index = new URL("index.html", output);
const publicPaths = ["academy", "academy/book", "academy/foundation", "academy/professional", "academy/quantitative", "veto-charts", "veto-chart-engine-comparison", "eye-lite", "community", "community/moderation", "pricing", "billing", "register", "login", "account", "terms", "privacy", "risk-disclosure", "support"];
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
console.log("VETO Charts V151 Integrated Review artifact (not production certified):");
console.log("  publishPath: dist/charts-review");
console.log("  root: /");
for (const path of publicPaths) console.log("  route: /" + path + "/");
console.log("  source: consumer Charts, Eye Lite, Community, Academy and disabled merchant preview; no fake live market feed");
