import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(p,"utf8");

test("the original HELIX Command Center is visible instead of a mandatory Research Explorer",()=>{
 const route=read("src/routes/helix-private.tsx");
 for(const marker of [
  'vi-helix-operational','<nav className="vi-side"',
  'Intelligence Engine','Exchanges','Risk Mandate','Positions & Orders',
  'Performance','Settings & Security',
  'VetoLiveWorkspace ru={ru} helix',
  'VetoHelixVenues ru={ru}',
  'VetoLiveBotControls ru={ru} helix',
  '<RiskMandate ru={ru}/>',
  '<Ledger ru={ru} view={view}/>',
 ]) assert.ok(route.includes(marker),"Original cockpit surface missing: "+marker);
 assert.doesNotMatch(route,/<VetoHelixMemberGate ru=\{ru\}>/);
 assert.doesNotMatch(route,/import ["']@\/components\/charts\/veto-helix-private-premium.css/);
 assert.doesNotMatch(route,/#vhp-explorer-title|HELIX \/ RESEARCH EXPLORER/);
});

test("HELIX current work is preserved as capabilities without taking over original landing",()=>{
 const route=read("src/routes/helix-private.tsx");
 assert.match(route,/const \{ view = "overview", mode = "live" \}/);
 assert.match(route,/mode: "paper"/);
 assert.match(route,/<VetoHelixMarketUniverse ru=\{ru\}\/>/);
 assert.ok(!route.includes('view === "intelligence" && <div className="vi-panel"><HelixResearchScale'));
 assert.ok(route.includes('view === "explore" ? <HelixDiscover ru={ru}/>'));
 assert.match(route,/HelixResearchEvidence ru=\{ru\}/);
 assert.match(route,/<VetoProductArt kind="helix"\/>/);
});

test("returning the UI does not disable server-side HELIX/owner/trade protections",()=>{
 const api=read("src/routes/api.charts-live.ts");
 const acl=read("src/lib/veto-charts-live-execution.server.ts");
 const auth=read("src/routes/api.helix-access.ts");
 const s=api+acl;
 assert.match(s,/verifyVetoChartsUser/);
 assert.match(s,/checkHelixPrivateAccess/);
 assert.match(s,/managedLiveTradingHostEnabled/);
 assert.match(auth,/verifyVetoChartsUser\(request\)/);
 assert.match(auth,/liveOrderAuthorized:false/);
 assert.doesNotMatch(read("src/routes/helix-private.tsx"),/bot-start|execute-mainnet-pilot|submitChartsSpotIntent/);
});
