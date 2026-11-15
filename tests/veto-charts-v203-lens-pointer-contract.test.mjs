import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {dirname,resolve} from "node:path";
import {fileURLToPath} from "node:url";

const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const read=(path)=>readFileSync(resolve(root,path),"utf8");

test("V203 closed mobile Lens overlay remains chart-click-through outside opener",()=>{
  const css=read("src/components/charts/veto-charts-v197-overlay-arbitration.css");
  assert.match(css,/@media\(max-width:700px\)/);
  assert.match(css, /\.v17-lens-overlay:not\(\[data-v46-lens-state="open"\]\)\s*\{[^}]*pointer-events:none;/);
  assert.match(css, /\.v17-lens-overlay:not\(\[data-v46-lens-state="open"\]\)\s*>\s*\.v17-lens-trigger\s*\{[^}]*pointer-events:auto;/);
  assert.doesNotMatch(css, /\.v10-workspace\[data-theme\] \.v10-chart\s*\{[^}]*pointer-events:none/);
});

test("V203 DOM preserves the real Lens button and closed/open state in same wrapper",()=>{
  const experience=read("src/components/charts/veto-charts-experience.tsx");
  assert.match(experience,/className="v17-lens-overlay" data-veto-lens data-v46-lens-state=\{lensOpen \? "open" : "closed"\}/);
  assert.match(experience,/ref=\{lensTriggerRef\} className="v17-lens-trigger"/);
  assert.match(experience,/aria-expanded=\{lensOpen\}/);
  assert.match(experience,/setLensOpen\(true\)/);
  assert.match(experience,/setLensOpen\(false\)/);
});

test("V203 unchanged mobile HUD and Lens positions maintain non-overlap",()=>{
  const css=read("src/components/charts/veto-charts-v197-overlay-arbitration.css");
  assert.match(css,/\.v17-lens-overlay\s*\{\s*left:8px;top:8px;max-width:calc\(50% - 13px\);/);
  assert.match(css,/\.v137-chart-hud\[open\]/);
  assert.match(css,/\.v17-lens-trigger:focus-visible/);
  assert.match(css,/safe-area-inset-bottom/);
  assert.equal((css.match(/\{/g)||[]).length,(css.match(/\}/g)||[]).length);
});
