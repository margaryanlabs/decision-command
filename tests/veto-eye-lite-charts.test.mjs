import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read=(path)=>readFileSync(new URL("../"+path,import.meta.url),"utf8");

test("VETO Eye remains a public independent Charts route",()=>{
  const route=read("src/routes/eye-lite.tsx");
  const page=read("src/components/charts/veto-eye-lite.tsx");
  assert.match(route,/createFileRoute\("\/eye-lite"\)/);
  const globe=page.match(/<VetoWorldEye\b[\s\S]*?\/>/)?.[0];
  assert.ok(globe,"Public globe must mount");
  assert.match(globe,/\bpublicMode\s+liteMode\b/);
  assert.match(globe,/\bcontext=\{liveContext\}/);
  assert.match(globe,/\bworkspaceVisible=\{workspace==="world"\}/);
  assert.match(page,/<h1>\{chartsProductSite\?"VETO ATLAS":"VETO EYE"\}<\/h1>/);
  assert.doesNotMatch(page,/service_role|serviceRole|getSession\(|placeOrder\(|createOrder\(/i);
});

test("VETO Eye stays in landing, terminal and personal member navigation",()=>{
  assert.match(read("src/components/charts/veto-landing-product-scenes.tsx"),/<TextLink ru=\{ru\} href="\/eye-lite"/);
  assert.match(read("src/components/charts/veto-terminal-v18.tsx"),/Link to="\/eye-lite" className="v18-eye-lite-link"/);
  assert.match(read("src/routes/__root.tsx"),/chartsProductSite\s*&&\s*!genesis\?<VetoChartsGlobalNav\/>:null/);
  const nav=read("src/components/charts/veto-charts-global-nav.tsx");
  assert.match(nav,/\[routes\.atlas,"ATLAS","ATLAS"\]/);
  assert.match(nav,/const primary = \[[\s\S]*?routes\.today,[\s\S]*?routes\.terminal,[\s\S]*?routes\.ai,[\s\S]*?routes\.atlas,[\s\S]*?routes\.helix,/);
  assert.match(read("src/domain/veto-charts-workspaces.ts"),/atlas: "\/eye-lite"/);
  assert.match(read("src/components/charts/veto-eye-lite.tsx"),/href=\{continuityHref\("charts",selectedMarket,ru\)!\}/);
});

test("Obsidian is opt-in only, and the finance view hides nature event clutter",()=>{
  const earth=read("src/components/world/veto-world-eye.tsx");
  const shader=read("src/components/world/veto-earth-webgl.ts");
  const desk=read("src/components/charts/veto-eye-lite-desk.tsx");
  assert.match(shader,/u_obsidian/);
  assert.match(shader,/u_obsidian>\.5/);
  assert.match(earth,/createEyeWebGlobe\(element,imagery,landMask\(\),liteMode\)/);
  assert.match(earth,/liteMode&&liteLayer==="policy"\?\[\]:filteredEvents/);
  assert.match(desk,/onMode\("policy"\)/);
  assert.match(desk,/onMode\("world"\)/);
  assert.match(earth,/WorldPolicyDesk/);
  assert.match(earth,/mode=\{liteLayer\}/);
  assert.match(earth,/VetoEyeGlobeBriefing/);
  assert.match(earth,/useWorldEvents/);
  assert.doesNotMatch(desk,/\bprofit guaranteed\b|make a trade|predict 100%/i);
});

test("Mobile observatory is compact and keeps the real source and disclosure",()=>{
  const css=read("src/components/charts/veto-eye-lite.css");
  const desk=read("src/components/charts/veto-eye-lite-desk.tsx");
  assert.match(css,/background:#000!important/);
  assert.match(css,/@media\(max-width:600px\)/);
  assert.match(css,/prefers-reduced-motion:reduce/);
  assert.match(desk,/sourceUrl/);
  assert.match(desk,/not a trade signal/);
  assert.match(desk,/Financial centers/);
});
