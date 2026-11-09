import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";

const read=(path)=>readFileSync(new URL("../"+path,import.meta.url),"utf8");

test("V91 mobile signup opens with a Russian-language, accessible card above brand copy",()=>{
  const page=read("src/components/charts/veto-charts-account.tsx");
  const css=read("src/components/charts/veto-charts-v91-intelligence-brand.css");
  assert.match(page,/Понимай рынок/);
  assert.match(page,/Проверяй каждый вывод/);
  assert.match(css,/\.vc73-auth \.vc73-card\{order:0\}/);
  assert.match(css,/\.vc73-auth \.vc73-story\{order:1/);
  assert.match(page,/type="email"/);
  assert.match(page,/!normalizeVetoMemberEmail\(email\)/);
  assert.match(page,/code.length!==6/);
});

test("V91 landing reveals all capability cards on demand for narrow screens",()=>{
  const page=read("src/components/charts/veto-charts-v86-landing.tsx");
  const css=read("src/components/charts/veto-charts-v91-intelligence-brand.css");
  assert.match(page,/showAllFeatures,setShowAllFeatures/);
  assert.match(page,/id="vc86-feature-grid"/);
  assert.match(page,/data-expanded=\{showAllFeatures\}/);
  assert.match(page,/aria-expanded=\{showAllFeatures\}/);
  assert.match(page,/aria-controls="vc86-feature-grid"/);
  assert.match(page,/Показать все 6 возможностей/);
  assert.match(css,/data-expanded="false"\]>.vc86-card:nth-child\(n\+4\)\{display:none\}/);
  assert.match(css,/\.vc86-landing \.vc86-features-toggle\{/);
  assert.match(page,/<VetoV87MotionChart ru=\{ru\}\/>/);
});

test("V91 preview still keeps all private account routes and research chart",()=>{
  const script=read("scripts/prepare-charts-render-preview.mjs");
  assert.match(script,/"veto-charts", "register", "login", "account"/);
  assert.match(script,/copyFile\(index, new URL\("index.html", dir\)\)/);
});
