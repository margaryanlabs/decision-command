import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(p,"utf8");
const route=read("src/routes/helix-private.tsx");
const center=read("src/components/charts/veto-helix-command-center.tsx");
const art=read("src/components/charts/veto-helix-visual-art-v246.tsx");
const research=read("src/components/charts/veto-helix-research-evidence.tsx");
const style=read("src/components/charts/veto-helix-v246-approved.css");
const script=read("tests/veto-helix-private-browser-release.mjs");
const pkg=JSON.parse(read("package.json"));

test("Approved dual screens isolate the research scale exclusively in Discover",()=>{
  assert.ok(route.includes('view === "explore" ? <HelixDiscover ru={ru}/>'));
  assert.ok(route.includes('data-helix-discover'));
  assert.equal((route.match(/<HelixResearchScale ru=\{ru\}\/>/g)||[]).length,1);
  assert.equal((route.match(/<HelixResearchEvidence ru=\{ru\}\/>/g)||[]).length,1);
  assert.doesNotMatch(route,/view === "intelligence" && <div className="vi-panel"><HelixResearchScale/);
  assert.ok(route.includes('view === "explore"'));
  assert.ok(route.includes(': <Ledger ru={ru} view={view}/>'));
  assert.ok(route.includes('view === "risk" && (live ? <VetoLiveBotControls ru={ru} helix focusRisk/> : <RiskMandate ru={ru}/>)}'));
});

test("Discover reproduces approved sourced metric and interactive five-step process",()=>{
  for(const name of ['"observe"','"research"','"challenge"','"decide"','"control"'])
    assert.ok(research.includes("id:"+name),"Stage missing: "+name);
  for(const token of ['674,802,060','2026-10-10','4,380','2,190','HELIX Q-001','VETO ZERO'])
    assert.ok(research.includes(token),"Research citation missing: "+token);
  assert.ok(research.includes('aria-pressed={stage===item.id}'));
  assert.ok(research.includes('onClick={()=>setStage(item.id)}'));
  assert.ok(research.includes('id="vh246-process"'));
  assert.ok(route.includes('href="#vh246-process"'));
  assert.ok(route.includes('search={{view:"markets",mode:"live"}}'));
  assert.ok(route.includes('<VetoHelixMemberJourney ru={ru} placement="discover"/>'));
  assert.ok(research.includes('<VetoHelixMeshArt/>'));
  assert.ok(research.includes('<VetoHelixMiniCandles/>'));
  assert.doesNotMatch(research,/mockEquity|mockProfit|Math.random/);
});

test("Paper mockup uses owner scoped real states, not a second evidence counter or invented activity",()=>{
  assert.ok(center.includes('data-helix-paper-v246'));
  assert.ok(center.includes('<VetoHelixMeshArt compact/>'));
  assert.ok(center.includes('phase==="EMPTY"&&<div className="vh246-paper-summary"'));
  assert.ok(center.includes('phase==="EMPTY"&&<nav className="vh246-paper-journey"'));
  assert.ok(center.includes('phase==="EMPTY"&&<a className="vh246-paper-next"'));
  assert.ok(center.includes('phase==="EMPTY"?<VetoHelixLayerArt/>'));
  assert.ok(center.includes('href="/helix-private?view=risk&mode=paper"'));
  assert.ok(center.includes('href="/helix-private?view=intelligence&mode=paper"'));
  assert.ok(center.includes('href="/helix-private?view=markets&mode=paper"'));
  assert.ok(center.includes('const verified='));
  assert.ok(center.includes('vetoChartsSupabase()'));
  assert.ok(center.includes('client.auth.getUser()'));
  assert.ok(center.includes('eq("owner_user_id",owner)'));
  assert.doesNotMatch(center,/674,802,060|<HelixResearchScale|<HelixResearchEvidence/);
  assert.doesNotMatch(center,/execute-mainnet-pilot|placeOrder|mockProfit|SAMPLE_EQUITY/);
});

test("Geometric SVG graphics are coded, deterministic, responsive and not fabricated market data",()=>{
  for(const component of ["VetoHelixMeshArt","VetoHelixLayerArt","VetoHelixMiniCandles"])
    assert.ok(art.includes("export function "+component));
  assert.ok(art.includes('viewBox="0 0 640 340"'));
  assert.ok(art.includes('viewBox="0 0 220 154"'));
  assert.ok(art.includes('aria-hidden="true"'));
  assert.ok(art.includes('not a market price chart'));
  assert.doesNotMatch(art,/Math.random|Date.now|fetch\(|localStorage|<img/);
});

test("Approved Paper empty-journal icon matches the three floating rounded sheets",()=>{
  const layer=art.slice(art.indexOf("export function VetoHelixLayerArt"),
    art.indexOf("export function VetoHelixMiniCandles"));
  assert.ok(layer.includes('data-helix-paper-stack-v247'));
  assert.ok(layer.includes('viewBox="0 0 220 154"'));
  assert.ok(layer.includes('useId().replace(/:/g,"")'),"Each icon must have unique gradient/filter ids");
  assert.ok(layer.includes('stopColor="#681A2B"'),"Top layer uses official Burgundy");
  assert.ok(layer.includes('stroke="#681A2B"'),"Burgundy sheet has a restrained edge");
  assert.ok(layer.includes('strokeDasharray="1.2 5.8"'),"Reference vertical side dots");
  assert.ok(layer.includes('strokeLinecap="round"'),"Dotted line caps match approved design");
  assert.ok(layer.includes('filter={`url(#${glow})`}'),"Soft three-layer halo");
  assert.ok(layer.includes('strokeLinejoin="round"'),"Do not restore square polygon corners");
  assert.ok(layer.includes('fill={`url(#${graphiteBottom})`}'));
  assert.ok(layer.includes('fill={`url(#${graphite})`}'));
  assert.ok(layer.includes('fill={`url(#${top})`}'));
  assert.ok(center.includes('phase==="EMPTY"?<VetoHelixLayerArt/>'));
  assert.ok(center.includes('<VetoHelixLayerArt small/>'));
  assert.ok(style.includes('vhc-state>.vh246-layer'));
  assert.doesNotMatch(layer,/Math.random|Date.now|fetch\(|<img|#(?:ec4899|ff69b4|a855f7)/);
});

test("VETO palette and responsive interactions override old rose controls only on HELIX",()=>{
  assert.ok(route.includes('data-helix-visual-v246'));
  assert.ok(route.includes('veto-helix-v246-approved.css'));
  assert.ok(style.includes('[data-veto-helix-workspace][data-helix-visual-v246]'));
  for(const selector of [".vhr-slider input",".vhr-preset.is-selected",".vhr-picker button[aria-pressed",
    ".vhr-save",".vh246-paper-summary",".vh246-paper-journey",".vh246-discovery .vhe-protocol-steps"])
    assert.ok(style.includes(selector),"Missing premium color/geometry: "+selector);
  assert.ok(style.includes("accent-color:#681A2B"));
  for(const width of ["1060px","740px","520px","340px"])assert.ok(style.includes(width));
  assert.ok(style.includes("prefers-reduced-motion:reduce"));
  assert.ok(style.includes("focus-visible"));
  assert.equal((style.match(/\{/g)||[]).length,(style.match(/\}/g)||[]).length);
  assert.doesNotMatch(style,/#(?:ff69b4|a855f7|8b5cf6|ec4899|f472b6|db2777)/i);
});

test("V246 real Chromium script covers two screens without touching trade execution",()=>{
  assert.ok(script.includes("?view=explore&mode=live"));
  assert.ok(script.includes("?view=intelligence&mode=paper"));
  assert.ok(script.includes("?view=risk&mode=paper"));
  assert.ok(script.includes("Duplicated historical research appeared in Paper"));
  assert.ok(script.includes("Approved five-stage decision process absent"));
  assert.ok(script.includes('method==="GET"||method==="HEAD"'));
  assert.ok(pkg.scripts["test:helix"].includes("veto-helix-approved-visual-v246.test.mjs"));
});
