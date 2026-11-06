import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";

const assetsDir = fileURLToPath(new URL("../dist/charts-review/assets/", import.meta.url));
const entries = readdirSync(assetsDir).filter(name => name.endsWith(".js"));
const sizes = entries.map(name => ({
  name,
  bytes: statSync(assetsDir + name).size,
})).sort((a,b) => b.bytes - a.bytes);
const entry = sizes.find(item => /^index-[^/]+\.js$/.test(item.name));
assert.ok(entry, "Vite review index chunk must exist");
assert.ok(sizes.length >= 5,
  "Chart, legal, research, radar and prospective memory should be distinct JS assets");
for(const moduleName of [
  "veto-charts-experience",
  "veto-charts-legal",
  "veto-charts-market-radar",
  "veto-charts-decision-delta",
  "veto-charts-prospective-memory",
]){
  assert.ok(entries.some(name => name.startsWith(moduleName + "-")),
    "Expected real Vite split asset for " + moduleName);
}
assert.ok(sizes.some(item => item.bytes > entry.bytes),
  "The index chunk must be smaller than at least one deferred app chunk");
const html = readFileSync(new URL("../dist/charts-review/index.html", import.meta.url), "utf8");
assert.match(html, /\/assets\/index-[^"]+\.js/);
const result = {
  verdict: "PASS",
  initialBootstrapBytes: entry.bytes,
  allJsBytes: sizes.reduce((n,item) => n + item.bytes,0),
  deferredAssets: sizes.filter(item => item.name !== entry.name),
  note: "Filesize only. Download and render timing require field/lab measurement.",
};
console.log("@@VETO_V48_BUNDLE", JSON.stringify(result));
