import assert from "node:assert/strict";
import { copyFile, mkdir, readFile, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";

// An isolated V10 React/Vite artifact. This command does not build/deploy the
// authenticated VETO app, alter its routes, or require a Nitro service.
const output = new URL("../dist/charts-review/", import.meta.url);
const index = new URL("index.html", output);
const routeDir = new URL("veto-charts/", output);
const routeIndex = new URL("veto-charts/index.html", output);
const html = await readFile(index, "utf8");
assert.match(html, /<div id="root"><\/div>/);
assert.match(html, /\/assets\/[^" ]+\.js/);
const buildScript = html.match(/src="(\/assets\/[^"]+\.js)"/);
assert.ok(buildScript, "V10 preview must include a Vite JS entrypoint");
const asset = new URL("." + buildScript[1], output);
assert.ok((await stat(asset)).isFile(), "Preview entrypoint not found in built output");
await mkdir(routeDir, { recursive: true });
await copyFile(index, routeIndex);
console.log("VETO Charts V10 Render-ready artifact:");
console.log("  publishPath: dist/charts-review");
console.log("  root: /");
console.log("  alias: /veto-charts/");
console.log("  source: V10 React component, real Hyperliquid OHLCV; no app fixtures");
