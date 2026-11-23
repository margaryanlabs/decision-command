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
    'HELIX / THE DECISION SYSTEM',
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
