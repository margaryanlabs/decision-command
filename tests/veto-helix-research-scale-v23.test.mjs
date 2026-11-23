import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const route=readFileSync("src/routes/helix-private.tsx","utf8");
const evidence=readFileSync("src/components/charts/veto-helix-research-evidence.tsx","utf8");
const evidenceCss=readFileSync("src/components/charts/veto-helix-research-evidence.css","utf8");
const premium=readFileSync("src/components/charts/veto-helix-private-premium.css","utf8");

test("HELIX historical VETO claim is explicitly a dated archive, not live fills",()=>{
  assert.match(evidence,/674,802,060/);
  assert.match(evidence,/10 October 2026/);
  assert.match(evidence,/2026-10-10/);
  assert.match(evidence,/historical research data records/i);
  assert.match(evidence,/current physical retention is not yet verified/i);
  assert.match(evidence,/not added to the historical snapshot/i);
  assert.doesNotMatch(evidence,/674,802,060\s*\+/);
});

test("recent source-specific studies are separated from historical ClickHouse count",()=>{
  for(const count of ["240","2,394","4,380","2,190"]){
    assert.ok(evidence.includes(count),"missing research source count "+count);
  }
  assert.match(evidence,/HELIX Q-001/);
  assert.match(evidence,/VETO ZERO/);
  assert.match(evidence,/How our research works/);
  assert.match(evidence,/historical VETO Intelligence \/ Decision Command metric/i);
  assert.doesNotMatch(evidence,/simulated 100% win rate|guaranteed return/i);
});

test("live is HELIX default, and research mode stays explicitly selectable",()=>{
  assert.match(route,/const \{ view = "overview", mode = "live" \} = Route.useSearch\(\)/);
  assert.match(route,/mode: search\["mode"\] === "live" \|\| search\["mode"\] === "paper"/);
  assert.match(route,/mode: "paper" \}\s*\}\)\}>/);
  assert.match(route,/search=\{\{ view: id === "overview" \? undefined : id, mode \}\}/);
  assert.ok(!route.includes('view === "intelligence" && <div className="vi-panel"><HelixResearchScale'));
  assert.equal(route.split('<HelixResearchScale ru={ru}/>').length-1,1,
    "Historical dataset counter must occur only in Discover");
  assert.match(route,/HelixResearchScale ru=\{ru\}/);
  assert.match(route,/HelixResearchEvidence ru=\{ru\}/);
  assert.match(route,/VetoLiveWorkspace ru=\{ru\} helix/);
  assert.match(route,/VetoHelixVenues ru=\{ru\}/);
  assert.match(route,/VetoLiveBotControls ru=\{ru\} helix/);
  assert.doesNotMatch(route,/VETO_CHARTS_LIVE_EXECUTION_CERTIFIED\s*=\s*true/);
});

test("research explanation visual is interactive and does not fabricate performance charts",()=>{
  for(const step of ['id:"observe"','id:"research"','id:"challenge"','id:"decide"']){
    assert.ok(evidence.includes(step),step);
  }
  assert.match(evidence,/aria-pressed=\{stage===item.id\}/);
  assert.match(evidence,/onClick=\{\(\)=>setStage\(item.id\)\}/);
  assert.doesNotMatch(evidence,/width:s.width|Math.random|mockProfit|fakeEquity/);
});

test("luxury palette and accessible narrow-layout presentation are scoped to HELIX",()=>{
  assert.match(premium,/--vhp-accent: #616b76/);
  assert.doesNotMatch(premium,/#681a2b|#a855f7|#8b5cf6|#ff69b4/i);
  assert.match(evidenceCss,/\[data-veto-helix-workspace\] \.vhe-scale/);
  assert.match(evidenceCss,/@media\(max-width:390px\)/);
  assert.match(evidenceCss,/@media\(max-width:620px\)/);
  assert.match(evidenceCss,/prefers-reduced-motion/);
  for(const css of [premium,evidenceCss]){
    assert.equal((css.match(/\{/g)||[]).length,(css.match(/\}/g)||[]).length);
  }
});
