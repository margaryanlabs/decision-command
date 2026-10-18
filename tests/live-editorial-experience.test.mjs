import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
const route=readFileSync(new URL("../src/routes/live.tsx",import.meta.url),"utf8");
const stylesheet=readFileSync(new URL("../src/components/public/veto-now-editorial.css",import.meta.url),"utf8");
const study=readFileSync(new URL("../src/components/public/discovery-server-lab.tsx",import.meta.url),"utf8");

test("LIVE shows the verified decision before radar and all complex research",()=>{
 const stage=route.indexOf('id="veto-live-decision-stage"');
 const radar=route.indexOf('id="veto-live-radar"');
 const forensic=route.indexOf('id="veto-live-why" className="veto-now-fold"');
 const research=route.indexOf('id="veto-live-research"');
 assert.ok(stage>0&&radar>stage&&forensic>radar&&research>forensic);
 assert.match(route,/decisionReason\(snapshot.reasonCodes\[0\] \?\? snapshot.summaryCode, ru\)/);
 assert.match(route,/selectedDecisionCurrent/);
 assert.match(route,/<DecisionHero snapshot=\{snapshot\} \/>/);
 assert.match(route,/CommandMarketTrace symbol=\{snapshot.symbol\}/);
});
test("complex data stays accessible and mounts only on explicit user action",()=>{
 assert.match(route,/useState\(false\)/);
 assert.match(route,/setDetailsOpen\(value => !value\)/);
 assert.match(route,/setResearchOpen\(value => !value\)/);
 assert.match(route,/detailsOpen && <div id="veto-live-entry-panel"/);
 assert.match(route,/researchOpen && <div id="veto-live-research-panel"/);
 assert.match(route,/aria-controls="veto-live-entry-panel"/);
 assert.match(route,/aria-controls="veto-live-research-panel"/);
 assert.match(route,/href="#veto-live-research" onClick=\{\(\) => setResearchOpen\(true\)\}/);
 assert.match(route,/LiveOpportunityBoard/);
 assert.match(route,/LiveEntryForensics/);
 assert.match(route,/LiveDiscoveryPanel/);
});
test("research methodology is visually progressive but all five research layers remain intact",()=>{
 assert.match(study,/<details className="veto-srv-study__advanced">/);
 for(const component of ["DiscoveryIntegrityConsole","DiscoveryModelQuality","DiscoveryPeerScorecards",
 "DiscoveryFrictionPanel","DiscoveryArchivePanel"]){
   assert.ok(study.includes("<"+component),component);
 }
 assert.ok(study.includes("<DiscoveryPeerScorecards cases={cases.rows} outcomes={outcomes.rows}/>"));
});
test("graphite redesign is scoped to LIVE and supports light, mobile, statuses and focus",()=>{
 assert.match(route,/import "@\/components\/public\/veto-now-editorial.css"/);
 assert.match(stylesheet,/\.public-observatory/);
 assert.match(stylesheet,/#13171e/);
 assert.match(stylesheet,/#1b2028/);
 assert.match(stylesheet,/data-veto-appearance="light"/);
 assert.match(stylesheet,/@media\(max-width:610px\)/);
 assert.match(stylesheet,/aria-expanded=true/);
 assert.match(stylesheet,/focus-visible/);
 assert.match(stylesheet,/veto-now-reason/);
 assert.doesNotMatch(route,/EXECUTE_TRADE|submitOrder|placeOrder/);
});
