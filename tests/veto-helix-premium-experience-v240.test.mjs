import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const route = readFileSync("src/routes/helix-private.tsx", "utf8");
const css = readFileSync("src/components/charts/veto-helix-command-v240.css", "utf8");
const member = readFileSync("src/components/charts/veto-helix-member-journey-v241.tsx", "utf8");

test("HELIX v240 retains the restored live command route and trade authority", () => {
  for (const marker of [
    'const { view = "overview", mode = "live" }',
    'data-veto-helix-workspace',
    '<VetoLiveWorkspace ru={ru} helix positionsOnly={view === "positions"}/>',
    '<VetoHelixVenues ru={ru}/>',
    '<VetoLiveBotControls ru={ru} helix focusRisk/>',
    '<RiskMandate ru={ru}/>',
    '<Ledger ru={ru} view={view}/>',
    'mode: "paper"',
    'data-mode="preview"',
  ]) assert.ok(route.includes(marker), "Restored operational surface missing: " + marker);
  assert.doesNotMatch(route, /<VetoHelixMemberGate ru=\{ru\}>/);
  assert.doesNotMatch(route, /bot-start|execute-mainnet-pilot|submitChartsSpotIntent/);
});

test("Discovery is a separate opt-in product story, not a replacement paywall", () => {
  for (const marker of [
    'view === "explore" ? <HelixDiscover ru={ru}/>',
    'data-helix-discover',
    '<VetoHelixLayerArt small/>',
    'HELIX / CONNECTED EXECUTION',
    '<HelixResearchScale ru={ru}/>',
    '<HelixResearchEvidence ru={ru}/>',
  ]) assert.ok(route.includes(marker), "Missing product discovery element: " + marker);
  assert.match(member, /HELIX \/ PRIVATE MEMBERSHIP/);
  assert.ok(member.includes('href="/billing?plan=HELIX"'));
  assert.ok(member.includes('search={{view:undefined,mode:"live"}}'));

  assert.ok(route.includes('<VetoHelixMemberJourney ru={ru} placement="discover"/>'));
  assert.doesNotMatch(route, /HELIX \/ RESEARCH EXPLORER/);
  assert.doesNotMatch(route, /guaranteed profit|guaranteed returns|verified win rate/i);
});

test("Trade and demo are distinguished, with live first", () => {
  const controls = route.slice(route.indexOf('className="vi-mode vi-mode-inline vi-helix-mode"'));
  assert.ok(controls.indexOf('data-mode="preview"') < controls.indexOf('mode: "paper"'));
  assert.match(controls, /Virtual capital\. No orders are sent to an exchange/);
  assert.match(controls, /Exchange access and status are checked for your account/);
  assert.match(controls, /Selecting this workspace does not start the bot/);
  assert.match(controls, /Strategy, exchange and risk approval are checked separately/);
  for(const target of ['view: "exchanges", mode: "live"', 'view: "risk", mode: "live"', 'view: "positions", mode: "live"'])
    assert.ok(route.includes(target), "Missing functional quick-start: " + target);
});

test("Premium styling is scoped, accessible and Fold-friendly", () => {
  assert.match(route, /import "@\/components\/charts\/veto-helix-command-v240\.css"/);
  assert.match(css, /\[data-veto-helix-workspace\]/);
  assert.match(css, /--hx-bg: #0A0A0C/);
  assert.match(css, /--hx-brand: #681A2B/);
  assert.match(css, /\.vhr-preset\.is-selected/);
  assert.match(css, /overflow-x:auto/);
  for(const width of ["1100px","900px","620px","360px"]) assert.ok(css.includes(width));
  assert.match(css, /prefers-reduced-motion:reduce/);
  assert.match(css, /focus-visible/);
  assert.equal((css.match(/\{/g)||[]).length,(css.match(/\}/g)||[]).length, "CSS blocks must balance");
});

test("Master mobile navigation covers the four primary routes and all remaining sections", () => {
  const mobile=route.slice(route.indexOf("const mobileSections = ["),route.indexOf("function HelixLiveAnalysisStatus"));
  for(const id of ["overview","intelligence","risk","positions"]) assert.ok(mobile.includes('id:"'+id+'"'));
  assert.match(mobile,/sections\.filter\(item => !mobileSections\.some/);
  assert.match(mobile,/search=\{\{view:id,mode\}\}/);
  assert.match(mobile,/key=\{mode\+":"\+view\}/);
  assert.match(mobile,/aria-current=\{view===id\?"page":undefined\}/);
  assert.match(route,/<HelixMobileNavigation ru=\{ru\} mode=\{mode\} view=\{view\}\/>/);
});

test("Live strategy and performance have explicit unverified state rather than overview alias", () => {
  assert.match(route,/const activeSection = view;/);
  assert.match(route,/const liveAnalysisView = live && \(view === "intelligence" \|\| view === "performance"\)/);
  assert.match(route,/ledgerView && !liveAnalysisView && \(live \?/);
  assert.match(route,/data-helix-live-analysis=\{view\}/);
  assert.match(route,/Paper results are not real trading performance/);
  assert.match(route,/search=\{\{view:undefined,mode:"live"\}\}/);
  assert.match(route,/search=\{\{view,mode:"paper"\}\}/);
});

test("Master shell CSS stays route-scoped and supplies mobile and light contrast rules", () => {
  const master=readFileSync("src/components/charts/veto-helix-design-master.css","utf8");
  assert.match(route,/veto-helix-design-master\.css/);
  assert.match(master,/grid-template-columns:repeat\(5,minmax\(0,1fr\)\)/);
  assert.match(master,/\[data-veto-helix-workspace\]\[data-helix-command-shell\]/);
  assert.match(master,/data-veto-appearance="light"/);
  assert.match(master,/min-height:44px/);
  assert.match(master,/focus-visible/);
  assert.equal((master.match(/\{/g)||[]).length,(master.match(/\}/g)||[]).length);
});

test("Master operations shows account status before chart and keeps shared controls", () => {
  const workspace=readFileSync("src/components/charts/veto-execution-workspace.tsx","utf8");
  const pulse=readFileSync("src/components/charts/veto-helix-runtime-pulse.tsx","utf8");
  assert.ok(workspace.indexOf("<VetoHelixRuntimePulse ru={ru}/>")<workspace.indexOf("<HelixMarketTerminal ru={ru}/>"));
  assert.ok(workspace.indexOf("<VetoLiveBotControls ru={ru} helix={helix}/>")<workspace.indexOf("<HelixMarketTerminal ru={ru}/>"));
  assert.ok(workspace.indexOf("<SharedExchangeHub ru={ru}")<workspace.indexOf("<VetoHelixExchangeGuide ru={ru}/>"));
  assert.match(workspace,/VetoManagedFuturesLedger ru=\{ru\} helix=\{helix\}/);
  assert.match(pulse,/data-helix-read-time/);
  assert.match(pulse,/Browser receipt time, not exchange sync or market observation time/);
  assert.match(pulse,/ARMED is not RUNNING/);
  assert.match(pulse,/A RUNNING record does not confirm an order fill/);
  assert.match(pulse,/Stopping a bot does not close a position/);
  assert.match(pulse,/recordedStates.map/);
  assert.doesNotMatch(pulse,/method:"POST"|bot-start|execute-mainnet-pilot/);
});

test("Paper draft boundary precedes inputs and links separately to Live mandate", () => {
  const risk=readFileSync("src/components/charts/veto-helix-risk-mandate.tsx","utf8");
  assert.ok(risk.indexOf("data-helix-paper-boundary")<risk.indexOf('className="vhr-presets"'));
  assert.ok(risk.indexOf('className="vh-master-risk-illustration"')<risk.indexOf('className="vhr-inputs"'));
  assert.match(risk,/href="\/helix-private\?view=risk&mode=live"/);
  assert.match(risk,/status:"DRAFT",server_enforced:false/);
  assert.match(risk,/vc_helix_has_paper_access/);
});

test("Master portfolio is owner-scoped read-only and reuses existing evidence", () => {
  const portfolio=readFileSync("src/components/charts/veto-helix-portfolio-master.tsx","utf8");
  const workspace=readFileSync("src/components/charts/veto-execution-workspace.tsx","utf8");
  assert.match(workspace,/helix && positionsOnly && <VetoHelixPortfolio ru=\{ru\}\/>/);
  assert.match(portfolio,/method:"GET"/);
  assert.match(portfolio,/before\.data\.session\?\.user\.id!==identity\.owner/);
  assert.match(portfolio,/after\.data\.session\?\.access_token!==identity\.token/);
  assert.match(portfolio,/raw\.every\(isAccount\)/);
  assert.match(portfolio,/view:"futures-position",accountId:account\.id,base/);
  assert.match(portfolio,/<VetoHelixExecutionEvidence key=\{account\.id\+/);
  assert.match(portfolio,/No verified aggregate/);
  assert.match(portfolio,/key=\{generation\}/);
  assert.doesNotMatch(portfolio,/method:"POST"|bot-start|execute-mainnet-pilot|placeOrder/);
});

test("Paper context and decision evidence are limited to verified loaded journal", () => {
  const paper=readFileSync("src/components/charts/veto-helix-command-center.tsx","utf8");
  assert.match(paper,/phase==="LOADED"&&run&&state/);
  assert.match(paper,/data-helix-paper-context/);
  assert.match(paper,/Cash balance is not marked-to-market equity/);
  assert.match(paper,/data-helix-paper-performance-limit/);
  assert.match(paper,/up to 100 events and 20 funding records/);
  assert.match(paper,/Journal hash is not independent proof of execution or performance/);
  assert.match(paper,/\{e\.chain_hash\}/);
  assert.match(paper,/ACCOUNT STATUS NOT CHECKED HERE/);
});

test("Live strategy registry is account-scoped read-only and fails closed", () => {
  const registry=readFileSync("src/components/charts/veto-helix-portfolio-master.tsx","utf8");
  assert.match(route,/<VetoHelixStrategyReleases ru=\{ru\}\/>/);
  assert.match(registry,/view:"bot-releases",accountId,market/);
  assert.match(registry,/raw\.every\(isRelease\)/);
  assert.match(registry,/row\.strategy==="HELIX"/);
  assert.match(registry,/Date\.parse\(row\.expiresAt\)>clock/);
  assert.match(registry,/Expiry alone does not confirm revocation state/);
  assert.match(registry,/key=\{account\.id\+":"\+market\+":"\+revision\}/);
  assert.doesNotMatch(registry,/method:"POST"|bot-start|execute-mainnet-pilot/);
});
test("HELIX status and subscription copy do not grant execution", () => {
  const controls=readFileSync("src/components/charts/veto-live-bot-controls.tsx","utf8");
  assert.match(controls,/helix\?helixReported:reported/);
  assert.match(controls,/Run registered/);
  assert.match(controls,/Mandate registered/);
  assert.match(controls,/data-helix-run-state/);
  assert.match(controls,/A RUNNING record does not prove an order fill/);
  assert.match(member,/Membership is not live order authorization/);
  assert.match(member,/result\["liveOrderAuthorized"\] !== false/);
  assert.match(member,/data-helix-membership-boundary/);
});
