import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(path,"utf8");

test("legacy HELIX Risk Mandate and Paper Observatory use a neutral graphite/titanium palette",()=>{
  for(const path of ["src/components/charts/veto-helix-risk-mandate.css","src/components/charts/veto-helix-command-center.css"]){
    const css=read(path);
    const hex=css.match(/#[0-9a-fA-F]{6}\b/g)||[];
    assert.ok(hex.length>35,path+" has insufficient color coverage");
    const warm=hex.filter(c=>{
      const r=parseInt(c.slice(1,3),16),g=parseInt(c.slice(3,5),16),b=parseInt(c.slice(5,7),16);
      return r>70&&r>g*1.14&&r>b*1.04;
    });
    assert.deepEqual(warm,[],path+" must not introduce burgundy/pink UI shades");
    assert.doesNotMatch(css,/#681a2b|#a5626e|#ab747d/i);
  }
});

test("HELIX risk percentages use actual titanium slider fill, accessible values and slim range thumbs",()=>{
  const component=read("src/components/charts/veto-helix-risk-mandate.tsx");
  const style=read("src/components/charts/veto-helix-risk-mandate.css");
  assert.match(component,/--vhr-fill/);
  assert.match(component,/aria-valuetext/);
  assert.match(component,/Math\.max\(0,Math\.min\(100/);
  assert.match(style,/::-webkit-slider-thumb/);
  assert.match(style,/::-moz-range-thumb/);
  assert.match(style,/var\(--vhr-fill,0%\)/);
  assert.match(style,/prefers-reduced-motion/);
});

test("historical 674M is prominent in Research and Overview while 4380 is a labeled study sample",()=>{
  const scale=read("src/components/charts/veto-helix-research-evidence.tsx");
  const route=read("src/routes/helix-private.tsx");
  assert.match(scale,/674,802,060/);
  assert.match(scale,/10 October 2026/);
  assert.match(scale,/Independent reconciliation/);
  assert.match(scale,/4,380/);
  assert.match(scale,/<details className="vhe-samples">/);
  assert.match(scale,/not the total research data volume/);
  assert.match(route,/activeSection === "intelligence"\) && <HelixResearchScale/);
  assert.match(route,/mode = "live"/);
});

test("Live Execution Desk exposes lifecycle and real position/readout fields but no fictional PnL",()=>{
  const route=read("src/routes/helix-private.tsx");
  const desk=read("src/components/charts/veto-execution-workspace.tsx");
  const controls=read("src/components/charts/veto-live-bot-controls.tsx");
  const style=read("src/components/charts/veto-helix-titanium-v231.css");
  assert.match(route,/veto-helix-titanium-v231\.css/);
  for(const needle of ["01 / CONNECT","02 / VALIDATE","03 / EXECUTE","04 / RECONCILE"])assert.ok(desk.includes(needle));
  for(const needle of ["Exchange position","Entry","Unrealized PnL","Exchange conditional orders","Account funding over 24 hours","Futures orders and fills","Trade PnL · USDT"])assert.ok(controls.includes(needle));
  assert.match(controls,/PnL is shown before fees and funding/);
  assert.match(controls,/bot-emergency/);
  assert.match(style,/vhp-execution-sequence/);
  assert.match(style,/vhp-live-position-grid/);
  assert.match(style,/max-width:620px/);
  assert.doesNotMatch(controls,/MOCK_PNL|FAKE_PNL|GUARANTEED_RETURN/);
});


test("automation RUNNING is not misrepresented as merely armed; STOP does not imply flat",()=>{
 const source=read("src/components/charts/veto-live-bot-controls.tsx");
 assert.match(source,/Automation running · verify fills/);
 assert.match(source,/Pausing or stopping automation is not proof that the exchange position is closed/);
 assert.match(source,/vhp-position-caution/);
});


test("Paper empty state never silently routes into Live risk setup",()=>{
 const journal=read("src/components/charts/veto-helix-command-center.tsx");
 assert.match(journal,/HELIX Research Ledger/);
 assert.match(journal,/href="\/helix-private\?view=risk&mode=paper"/);
 assert.match(journal,/href="\/helix-private\?mode=live"/);
 assert.match(journal,/No Paper runs does not imply no live exchange executions/);
});
