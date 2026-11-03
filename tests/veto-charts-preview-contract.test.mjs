import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = new URL("../", import.meta.url);
const text = (path) => readFileSync(new URL(path, root), "utf8");

test("isolated V10 Vite review does not publish the main application's public tree", () => {
  const config = text("review/charts/vite.config.ts");
  assert.match(config, /publicDir:\s*fileURLToPath\(new URL\("\.\/public"/);
  assert.doesNotMatch(config, /publicDir:[^\n]*"\.\.\/\.\.\/public"/);
  const files = readdirSync(fileURLToPath(new URL("review/charts/public/", root)));
  assert.deepEqual(files, ["veto-mark.svg"],
    "only the approved brand mark belongs in the public V10 review build");
  const mark = text("review/charts/public/veto-mark.svg");
  assert.match(mark, /<svg[\s>]/);
  assert.equal(mark, text("public/veto-mark.svg"),
    "the preview logo must stay identical to the main VETO brand logo");
});

test("V10 static build has the real React experience as its entry point", () => {
  const main = text("review/charts/main.tsx");
  assert.match(main, /import \{ VetoChartsExperience \} from/);
  assert.match(main, /<VetoChartsExperience\s*\/>/);
  assert.doesNotMatch(main, /fixture|demoChart|mockCandles|screenshot/i);
  const html = text("review/charts/index.html");
  assert.match(html, /src="\/main\.tsx"/);
  assert.match(html, /<div id="root"><\/div>/);
});

test("publishing must fail if dynamic chart, event study or real source code is missing", () => {
  const manifest = text("scripts/prepare-charts-render-preview.mjs");
  for (const marker of [
    "v10-chart",
    "v10-event-study",
    "v10-event-comparison",
    "candleSnapshot",
  ]) assert.ok(manifest.includes(marker), "missing required bundle contract " + marker);
  assert.match(manifest, /assert\.ok\(bundle\.includes\(marker\)/);
  assert.match(manifest, /dist\/charts-review/);
});
