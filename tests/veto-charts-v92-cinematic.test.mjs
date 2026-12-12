import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";

const read=(name)=>readFileSync(new URL("../"+name,import.meta.url),"utf8");
const landing=read("src/components/charts/veto-charts-v86-landing.tsx");
const account=read("src/components/charts/veto-charts-account.tsx");
const terminal=read("src/components/charts/veto-charts-experience.tsx");
const heroCSS=read("src/components/charts/veto-charts-v92-cinematic.css");
const accessCSS=read("src/components/charts/veto-charts-v92-access.css");
const terminalCSS=read("src/components/charts/veto-charts-v92-terminal.css");

test("V92 preview is visually distinct and preserves the real interactive chart",()=>{

  const css=read("src/components/charts/veto-landing-flagship.css");
  assert.match(landing,/vl-flagship/);
  assert.match(landing,/Understand the market/);
  assert.match(landing,/\{showGenesis\s*\?\s*<>\s*<VetoGenesisHero ru=\{ru\} account=\{ru \? account \+ "\?lang=ru" : account\}/);
  const explorer=read("src/components/charts/veto-landing-chart-explorer.tsx");
  assert.match(explorer,/data-landing-chart-source="archive"/);
  assert.match(explorer,/<VetoV87MotionChart ru=\{ru\} snapshot=\{LANDING_BTC_ARCHIVE\}/);
  assert.match(explorer,/Verified historical data is unavailable/);
  assert.match(landing,/<VetoLandingChartExplorer ru=\{ru\}\/>/);
  assert.match(landing,/href=\{local\("\/veto-charts"\)\}/);
  assert.match(landing,/const account = signedIn \? "\/account" : existingUserOnly \? "\/login" : "\/register"/);
  assert.match(css,/--vl-accent: #681a2b/);
  assert.match(css,/prefers-reduced-motion: reduce/);
  assert.match(heroCSS,/\.vc92-cinematic/);
});

test("V92 keeps the email code sign-in flow",()=>{
  assert.ok(account.includes('data-v92-access="rebuilt"'));
  assert.ok(account.includes("MEMBER SPACE"));
  assert.ok(account.includes("SECURE ACCESS"));
  assert.ok(account.includes("vc92-access-crest"));
  assert.ok(accessCSS.includes(".vc92-auth .vc73-card"));
  assert.ok(accessCSS.includes("@media(max-width:550px)"));
  assert.match(account, /id="vc73-email" type="email" autoComplete="email"/);
  assert.match(account, /id="vc73-code"/);
  assert.ok(account.includes("signInWithOtp"));
  assert.ok(account.includes("verifyOtp"));
});

test("V92 terminal is a visual-only refinement of real source-backed candles",()=>{
  assert.ok(terminal.includes('data-v92-terminal="visual-refresh"'));
  assert.ok(terminal.includes('className="vc92-terminal-release"'));
  assert.ok(terminal.includes('VetoChartsCanvas'));
  assert.ok(terminalCSS.includes(".v10-workspace[data-theme=\"dark\"][data-v92-terminal]"));
  assert.ok(!terminalCSS.includes("fillPrice") && !terminalCSS.includes("candleSnapshot"));
  assert.ok(terminalCSS.includes("@media(max-width:700px)"));
});
