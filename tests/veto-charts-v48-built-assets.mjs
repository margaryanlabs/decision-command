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
// V47 was a single 816.83 kB JS entry. No requirement that an optional
// chunk must exceed the bootstrap; the measured goal is reducing bootstrap
// parse weight while preserving route isolation and module boundaries.
const v47MonolithicEntryBytes = 816830;
assert.ok(entry.bytes < v47MonolithicEntryBytes / 2,
  "V48 bootstrap must be less than half the observed V47 monolithic entry");
assert.ok(sizes.some(item =>
  item.name.startsWith("veto-charts-experience-") && item.bytes > 100000),
  "The actual chart runtime must be in a substantial deferred chunk");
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
