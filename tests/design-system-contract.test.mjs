import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import { observedClosedCandles, PUBLIC_CANDLE_INTERVAL_MS } from "../src/domain/observed-closed-candles.ts";
import assert from "node:assert/strict";

const root = (file) => readFileSync(resolve(process.cwd(), file), "utf8");

const commandStyleFiles = [
  "src/components/command/command-cockpit.css",
  "src/components/command/decision-replay.css",
  "src/components/command/live-decision-theatre.css",
  "src/components/command/live-intelligence-show.css",
];

test("VETO HEX-based semantic colors are never passed as HSL channels", () => {
  for (const path of commandStyleFiles) {
    const css = root(path);
    assert.doesNotMatch(css, /hsla?\(var\(--[a-z-]+\)/, path);
  }
});

test("VETO Design System 2.0 declares stable, distinct semantic tokens", () => {
  const css = root("src/veto-design-system.css");
  for (const token of [
    "--veto-ds-brand", "--veto-ds-positive", "--veto-ds-negative",
    "--veto-ds-caution", "--veto-ds-evidence", "--veto-ds-unavailable",
    "--veto-ds-focus", "--veto-ds-text-label", "--veto-ds-radius-panel",
  ]) {
    assert.ok(css.includes(token + ":"), "missing design token " + token);
  }
  for (const state of ["LIVE", "DELAYED", "STALE", "UNAVAILABLE"]) {
    assert.ok(css.includes(`data-evidence-status="${state}"`));
  }
});

test("Touch and safe-area safeguards load after every visual layer", () => {
  const source = root("src/routes/__root.tsx");
  const links = [...source.matchAll(/href:\s*(\w+Css)\s*\}/g)].map((m) => m[1]);
  assert.ok(links.length >= 11, "expected all VETO stylesheets");
  assert.equal(links.at(-1), "responsiveSafetyCss");
  assert.ok(links.indexOf("vetoDesignSystemCss")>=0, "shared design tokens must load");
  assert.ok(links.indexOf("vetoDesignSystemCss")<links.lastIndexOf("responsiveSafetyCss"),
    "responsive safety CSS must override the design layer even when product themes are added");
  assert.equal(links.filter((name) => name === "responsiveSafetyCss").length, 1);
});

test("Shared panel, tag and stat primitives use one visual contract", () => {
  const source = root("src/components/shared/primitives.tsx");
  for (const selector of ["veto-ds-panel", "veto-ds-tag", "veto-ds-stat"]) {
    assert.ok(source.includes(selector), "missing shared primitive " + selector);
  }
});

test("Public and app shells share locale choices, including RTL support", () => {
  const app = root("src/components/shell/app-shell.tsx");
  const pub = root("src/components/public/public-nav.tsx");
  const dictionary = root("src/lib/i18n.tsx");
  assert.match(app, /LOCALE_OPTIONS\.map\(/);
  assert.match(pub, /LOCALE_OPTIONS\.map\(/);
  assert.match(dictionary, /localeDirection\(locale\)/);
  assert.match(dictionary, /document\.documentElement\.dir\s*=/);
  assert.match(app, /aria-label=\{locale === "ru" \? "Открыть навигацию"/);
});

test("Accessible focus indicators do not rely on hover or animations", () => {
  const css = root("src/veto-design-system.css");
  assert.match(css, /:focus-visible/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
  assert.match(css, /outline:\s*2px solid var\(--veto-ds-focus\)/);
});


test("Decision Command links target real in-page sections without hiding risk gates", () => {
  const page = root("src/routes/_shell.app.tsx");
  const anchors = [
    "veto-decision-current",
    "veto-decision-support",
    "veto-decision-journey",
    "veto-decision-system",
  ];
  for (const id of anchors) {
    assert.ok(page.includes(`id: "${id}"`), "missing navigation label for " + id);
    assert.ok(page.includes(`id="${id}"`), "broken in-page destination for " + id);
  }
  assert.match(page, /<DecisionWorkspace\s*\/>/);
  assert.match(page, /<InstitutionalCommand\s*\/>/);
  assert.match(page, /<DecisionEntry\s*\/>/);
});

test("Active specialist pages open the correct shared navigation disclosure", () => {
  const shell = root("src/components/shell/app-shell.tsx");
  assert.match(shell, /onToolRoute\s*=\s*TOOL_NAV\.some\(/);
  assert.match(shell, /if\s*\(onToolRoute\)\s*setToolsOpen\(true\)/);
  assert.match(shell, /aria-expanded=\{toolsOpen\}/);
  assert.match(shell, /onExpand\?\.\(\)/);
});

test("Source authority is rendered from observed runtime, not an unconditional LIVE claim", () => {
  const shell = root("src/components/shell/app-shell.tsx");
  assert.doesNotMatch(shell, /live sources · no simulation|живые данные · без симуляции/);
  assert.match(shell, /runtimeStatus === "LIVE"/);
  assert.match(shell, /Verify each market feed separately/);
  assert.match(shell, /to=\{authenticated \? "\/runtime" : "\/markets"\}/);
});

test("Decision page section map scrolls safely on narrow devices", () => {
  const css = root("src/veto-design-system.css");
  assert.match(css, /\.veto-ds-journey-nav__links/);
  assert.match(css, /scroll-margin-top:/);
  assert.match(css, /scroll-snap-type:\s*x proximity/);
  assert.match(css, /@media \(max-width: 767px\)/);
});


test("Markets evidence state tracks selected asset, never alphabetical first row", () => {
  const markets = root("src/components/markets/market-state-strip.tsx");
  assert.match(markets, /useActiveAsset\(\)/);
  assert.match(markets, /state\.bySymbol\[symbol\.toUpperCase\(\)\]/);
  assert.match(markets, /timestampMs\(row\.event_ts\)/);
  assert.doesNotMatch(markets, /state\.rows\[0\]/);
  assert.doesNotMatch(markets, /ageMs:\s*state\.ageMs/);
  assert.match(markets, /isTrusted \? "TRUSTED" : "FAIL-CLOSED"/);
});

test("Decision and Markets share freshness truth but not trading authority", () => {
  const decision = root("src/components/command/command-cockpit.tsx");
  const markets = root("src/components/markets/market-state-strip.tsx");
  for (const source of [decision, markets]) {
    assert.match(source, /EvidenceStatusBadge/);
    assert.match(source, /evidencePresentationStatus\(/);
  }
  assert.match(decision, /ADMISSION_MAX_AGE_MS/);
  assert.match(markets, /SAFETY_MAX_AGE_MS/);
});


test("Portfolio, Agent, Research and God's Eye use one cross-workspace navigation language", () => {
  const screens = [
    ["src/routes/_shell.portfolio.tsx", "portfolio"],
    ["src/routes/_shell.bots.tsx", "agent"],
    ["src/routes/_shell.intelligence.tsx", "research"],
    ["src/routes/_shell.gods-eye.tsx", "gods-eye"],
  ];
  const wayfinder = root("src/components/shared/workspace-wayfinder.tsx");
  for (const [path, name] of screens) {
    assert.match(root(path), new RegExp('WorkspaceWayfinder workspace="' + name + '"'));
  }
  for (const name of ["portfolio", "agent", "research", "gods-eye"]) {
    assert.ok(wayfinder.includes(name + ":" ) || wayfinder.includes('"' + name + '":'));
  }
  assert.match(wayfinder, /aria-label=\{ru \?/);
  assert.match(wayfinder, /<Link key=\{to\} to=\{to\}/);
  const css = root("src/veto-design-system.css");
  assert.match(css, /\.veto-ds-wayfinder__links/);
  assert.match(css, /scroll-snap-type:\s*x proximity/);
});

test("God's Eye shares active asset with Markets and cannot fake 'fresh' from transport", () => {
  const eye = root("src/routes/_shell.gods-eye.tsx");
  assert.match(eye, /useActiveAsset\(\)/);
  assert.match(eye, /setActiveSymbol\(next\)/);
  assert.match(eye, /PRODUCTION_DECISION_SYMBOLS\.some\(/);
  assert.doesNotMatch(eye, /useState\("BTC"\)/);
  assert.doesNotMatch(eye, /snapshot\.isLive \? \(ru \? "свежее"/);
  assert.match(eye, /evidencePresentationStatus\(/);
  assert.match(eye, /ADMISSION_MAX_AGE_MS/);
  assert.match(eye, /<EvidenceStatusBadge status=\{evidenceStatus\}/);
});

test("Shared heroes preserve working page content with readable typography", () => {
  const screens = [
    "src/routes/_shell.bots.tsx",
    "src/routes/_shell.intelligence.tsx",
    "src/routes/_shell.gods-eye.tsx",
    "src/components/portfolio/consolidated-portfolio.tsx",
    "src/components/portfolio/unobserved-portfolio.tsx",
  ];
  for (const path of screens) {
    assert.ok(root(path).includes("veto-ds-workspace-hero"), path);
  }
  const css = root("src/veto-design-system.css");
  assert.match(css, /\.veto-ds-workspace-hero h1/);
  assert.match(css, /font-size:\s*clamp\(/);
  const profile = root("src/components/account/my-veto-nav.tsx");
  assert.match(profile, /break-words leading-4/);
});


test("Shared hero type styles do not alter nested risk or sensor paragraphs", () => {
  const css = root("src/veto-design-system.css");
  assert.doesNotMatch(css, /\.veto-ds-workspace-hero\s+:is\(p,/);
  assert.match(css, /\.veto-ds-workspace-hero\s+\.gods-eye-cockpit__lede/);
});


test("Old CSS layers cannot override safe-area topbar geometry and readable bottom navigation", () => {
  const polish = root("src/veto-command-polish.css");
  const institutional = root("src/institutional-workstation.css");
  const responsive = root("src/responsive-safety.css");

  assert.doesNotMatch(polish, /\.veto-commandbar\s*\{[^}]*height:\s*82px\s*!important/s);
  assert.doesNotMatch(polish, /\.veto-commandbar\s*\{[^}]*padding-inline:\s*10px\s*!important/s);
  assert.doesNotMatch(institutional, /\.veto-commandbar\s*\{[^}]*padding-inline:\s*10px\s*!important/s);
  assert.doesNotMatch(polish, /\.veto-mobile-nav a\s*\{\s*font-size:\s*8px\s*!important/);
  assert.doesNotMatch(institutional, /height:\s*calc\(64px \+ env\(safe-area-inset-top, 0px\)\)\s*!important/);
  assert.doesNotMatch(institutional, /\.veto-mobile-nav a\s*\{\s*font-size:\s*9px\s*!important/);
  assert.match(responsive, /--veto-responsive-topbar-height:\s*72px/);
  assert.match(responsive, /--veto-responsive-topbar-height:\s*66px/);
  assert.match(responsive, /--veto-responsive-topbar-height:\s*56px/);
  assert.match(responsive, /top:\s*calc\(var\(--veto-responsive-topbar-height\)/);
});

test("Institutional decision and God's Eye information remains legible", () => {
  for (const path of [
    "src/components/command/command-cockpit.css",
    "src/gods-eye-cockpit.css",
  ]) {
    const css = root(path);
    const sizes = [...css.matchAll(/font-size:\s*(\d+(?:\.\d+)?)px\s*;/g)]
      .map((match) => Number(match[1]));
    assert.equal(sizes.filter((size) => size < 11).length, 0, path);
  }
  const cockpit = root("src/components/command/command-cockpit.css");
  assert.match(cockpit, /padding:\s*\.75rem \.75rem 2\.5rem/);
  const eye = root("src/gods-eye-cockpit.css");
  assert.match(eye, /grid-auto-columns:\s*132px/);
});

test("Shared finance charts reject NaN and use accessible compact chart text", () => {
  const source = root("src/components/shared/primitives.tsx");
  const css = root("src/veto-design-system.css");
  assert.match(source, /sparklinePoints\(data\)/);
  assert.match(source, /data-observation=\{valid \? "observed" : "unavailable"\}/);
  assert.match(source, /aria-valuetext=\{valid \? undefined : "Unavailable"\}/);
  assert.doesNotMatch(source, /linearGradient id=/);
  assert.match(css, /\.recharts-cartesian-axis-tick text/);
  assert.match(css, /\.recharts-legend-item-text/);
});


test("Public VETO v2 navigation preserves all legacy destinations without horizontal scrolling", () => {
  const nav = root("src/components/public/public-nav.tsx");
  const css = root("src/components/public/public-nav-v2.css");
  for (const route of ["/live", "/markets", "/research-terminal", "/academy", "/data", "/explore", "/frontier", "/forward-paper", "/bot", "/proof", "/pricing", "/auth"]) {
    assert.ok(nav.includes('"' + route + '"'), "missing public navigation route " + route);
  }
  assert.match(nav, /veto-public-nav__more--mobile/);
  assert.match(nav, /LOCALE_OPTIONS\.map\(/);
  assert.doesNotMatch(nav, /overflow-x-auto/);
  assert.match(css, /max-width:\s*420px/);
  assert.match(css, /:focus-visible/);
});

test("Public VETO v2 distinguishes quote observations from capital authority", () => {
  const landing = root("src/components/public/public-intelligence.tsx");
  const live = root("src/routes/live.tsx");
  const hook = root("src/data/intelligence/use-veto-live.ts");
  assert.match(landing, /s\.priceState === "LIVE"/);
  assert.match(landing, /current\?\.priceState === "STALE"/);
  assert.match(landing, /s && s\.isLive && !s\.hydrating && s\.updatedAt > 0/);
  assert.match(live, /snapshot\.priceState === "LIVE"/);
  assert.match(live, /snapshot\.priceState === "STALE"/);
  assert.match(live, /selectedDecisionCurrent \? decisionActionLabel/);
  assert.match(live, /classifyOpportunity\(snapshot, radar\.now\)/);
  assert.match(live, /veto-now-overview__boundary/);
  assert.match(hook, /priceState: snapshot\.priceState === "LIVE" \? "LIVE" : \(snapshot\.price \?\? cached\.price\) !== null \? "STALE"/);
  assert.doesNotMatch(hook, /snapshot\.priceState === "LIVE" \? "LIVE" : cached\.priceState/);
});

test("Public VETO v2 adapts evidence layouts to small screens without decorative fake charts", () => {
  const landing = root("src/routes/index.tsx");
  const pulse = root("src/components/public/public-intelligence.css");
  const liveStyle = root("src/components/public/public-live-v2.css");
  assert.match(landing, /veto-home-hero__actions/);
  assert.match(landing, /veto-home-hero__subroutes/);
  assert.match(root("src/components/public/public-intelligence.tsx"), /veto-theatre-price__meta/);
  assert.match(liveStyle, /grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  assert.match(liveStyle, /prefers-reduced-motion:reduce/);
});


test("Regime map never draws an unavailable regime as a fake observation", () => {
  const context = root("src/components/command/decision-context.tsx");
  const pulse = root("src/components/command/decision-experience.tsx");
  assert.match(context, /regime \? <div className="regime-visual">/);
  assert.match(context, /regime-unavailable/);
  assert.match(context, /useLiveRegimeProof\(symbol\)/);
  assert.match(pulse, /pulse-empty__market-link/);
  assert.match(root("src/components/public/public-live-v2.css"), /regime-unavailable/);
});


test("New public homepage tells a verifiable market-to-decision story before research", () => {
  const page = root("src/routes/index.tsx");
  const theatre = root("src/components/public/public-intelligence.tsx");
  const css = root("src/components/public/veto-home-hero.css");
  assert.match(page, /Not every signal/);
  assert.match(page, /veto-home-hero__name/);
  assert.match(page, /veto-home-hero__statement/);
  assert.match(page, /veto-home-method__grid/);
  assert.ok(page.indexOf("<PublicDataEvidence />") < page.indexOf("<ResearchFlowBeacon />"), "source proof must appear before research promotion");
  for (const name of ["OBSERVE", "DECIDE", "VERIFY"]) assert.ok(page.includes(name));
  assert.match(css, /veto-theatre-core__ring/);
  assert.match(css, /prefers-reduced-motion:reduce/);
  assert.match(theatre, /role="tablist"/);
  assert.match(theatre, /aria-selected=\{activeSymbol === symbol\}/);
  assert.match(theatre, /isCurrentDecision\(current\)/);
  assert.match(theatre, /decisionLive \&\& current \? current\.state\.replaceAll/);
  assert.match(theatre, /evidenceScore\(current\?\.confidence \?\? null, decisionLive\)/);
  assert.doesNotMatch(theatre, /Math\.random|syntheticChart|fakeSignal/);
});


test("VETO hero 15-minute trend is built only from public closed exchange candles", () => {
  const source = root("src/components/public/public-intelligence.tsx");
  const chartCss = root("src/components/public/veto-home-hero.css");
  assert.match(source, /fetchCandles\(symbol, "15m", 48\)/);
  assert.match(root("src/domain/observed-closed-candles.ts"), /row\.closeTime <= now/);
  assert.match(source, /observedClosedCandles\(rows, now\)/);
  assert.match(source, /status: contiguous \? "OBSERVED" : "UNAVAILABLE"/);
  assert.match(source, /series\.symbol === symbol \? series\.closes : \[\]/);
  assert.match(source, /No continuous verified series\. No synthetic chart\./);
  assert.match(chartCss, /veto-theatre-trail__chart/);
  assert.match(chartCss, /veto-theatre-trail__empty/);
});


test("MY VETO command v3 puts authoritative decision ahead of deep evidence and research promotion", () => {
  const workspace = root("src/components/command/decision-experience.tsx");
  const route = root("src/routes/_shell.app.tsx");
  const style = root("src/components/command/my-veto-command-v3.css");
  assert.match(route, /my-veto-command-v3/);
  assert.match(route, /<DecisionWorkspace\s*\/>/);
  assert.match(workspace, /<DecisionHero snapshot=\{presented\} \/>/);
  assert.ok(workspace.indexOf('<div className="decision-command-stage">') < workspace.indexOf('<EvidenceAtlas snapshots='), "atlas must be an optional deep-dive after the decision");
  assert.match(workspace, /<CommandMarketTrace symbol=\{snapshot\.symbol\} \/>/);
  assert.ok(route.indexOf('<section id="veto-decision-support"') < route.indexOf('<ResearchFlowBeacon compact />'), "research promo must follow primary decisions");
  assert.match(style, /min-height:460px !important/);
  assert.match(style, /@media \(max-width:530px\)/);
  assert.match(style, /:focus-visible/);
});

test("MY VETO suppresses cached verdicts and blocks unverified capital CTA", () => {
  const source = root("src/components/command/decision-experience.tsx");
  assert.match(source, /const decisionCurrent = isCurrentDecision\(snapshot, radar\.now\)/);
  assert.match(source, /const presentedState = decisionCurrent \? snapshot\.state : "UNAVAILABLE"/);
  assert.match(source, /state: "UNAVAILABLE" as const/);
  assert.match(source, /admission: null/);
  assert.match(source, /directionalAdmissions: \[\]/);
  assert.match(source, /const nextStep =\s*presentedState === "ENTER_LONG"/);
  assert.match(source, /const quoteCurrent = snapshot\.priceState === "LIVE" && !snapshot\.hydrating/);
  assert.match(source, /radar\.now - snapshot\.priceUpdatedAt <= 35_000/);
});

test("MY VETO market chart uses observed closed candles only, no synthetic gaps or prices", () => {
  const source = root("src/components/command/command-market-trace.tsx");
  assert.match(source, /fetchCandles\(symbol, "15m", 98\)/);
  const projector = root("src/domain/observed-closed-candles.ts");
  assert.match(projector, /row\.closeTime <= now/);
  assert.match(projector, /row\.low > 0 && row\.low <= row\.close && row\.close <= row\.high/);
  assert.match(projector, /row\.openTime - tail\[tail\.length - 1\]!\.at !== PUBLIC_CANDLE_INTERVAL_MS/);
  assert.match(projector, /tail\.length = 0/);
  assert.match(source, /source\.symbol === symbol \? source\.points/);
  assert.match(source, /points\.length >= 8/);
  assert.match(source, /No artificial points or zero-valued quotes/);
  assert.match(source, /aria-pressed=\{windowHours === hours\}/);
});


test("Global command strip cannot offer a trade action from expired or cached observations", () => {
  const strip = root("src/components/command/global-decision-strip.tsx");
  const proof = root("src/components/command/decision-experience.tsx");
  assert.match(strip, /const decisionCurrent = snapshot\.isLive && !snapshot\.hydrating/);
  assert.match(strip, /const displayedState = decisionCurrent \? snapshot\.state : "UNAVAILABLE"/);
  assert.match(strip, /primaryAction\(displayedState, symbol, ru\)/);
  assert.match(strip, /compactState\(displayedState, ru\)/);
  assert.match(strip, /\(decisionCurrent \? snapshot\.nextTrigger : null\)/);
  assert.match(strip, /quoteCurrent \? "PRICE LIVE" : "PRICE NOT CURRENT"/);
  assert.match(proof, /label=\{snapshot\.isLive && snapshot\.evidencePhase === "LIVE"/);
  assert.match(proof, /"EVIDENCE CURRENT"/);
  assert.match(proof, /"EVIDENCE NOT CURRENT"/);
  assert.match(proof, /live=\{snapshot\.isLive && snapshot\.evidencePhase === "LIVE"\}/);
  assert.match(proof, /visualBars && <div className="my-veto-proof-bar"/);
});


test("Fail-closed MY VETO presentation strips expired source provenance and trade control links", () => {
  const workspace = root("src/components/command/decision-experience.tsx");
  assert.match(workspace, /state: "UNAVAILABLE" as const,\s+updatedAt: 0/);
  assert.match(workspace, /modelVersion: null,\s+reasonCodes: \["LIVE_DATA_UNAVAILABLE"\]/);
  assert.match(workspace, /evidenceId: null,\s+source: "NONE" as const/);
  assert.match(workspace, /marketState=\{presentedState\}/);
  assert.match(workspace, /<DecisionEvidence snapshot=\{presented\} \/>/);
  assert.match(workspace, /decisionCurrent && snapshot\.state\.startsWith\("ENTER"\)/);
  assert.match(workspace, /<Link to="\/gods-eye">/);
  assert.match(workspace, /my-veto-quote-caveat/);
  const route = root("src/routes/_shell.app.tsx");
  assert.match(route, /<UnifiedAssetScope compact\/>/);
  assert.match(route, /my-veto-command-v3/);
});


const CANDLE_TEST_AT = Date.parse("2026-10-11T15:00:00Z");
const candleFixture = (i, overrides = {}) => {
  const openTime = CANDLE_TEST_AT - (12 - i) * PUBLIC_CANDLE_INTERVAL_MS;
  return {
    openTime, closeTime: openTime + PUBLIC_CANDLE_INTERVAL_MS - 1,
    open: 100 + i, close: 100.5 + i,
    high: 102 + i, low: 99 + i, volume: 12 + i,
    trades: 12, ...overrides,
  };
};

test("Observed market projector keeps authentic, ordered closed exchange OHLC with volume", () => {
  const values = Array.from({length:12}, (_,i) => candleFixture(i));
  const projected = observedClosedCandles([...values].reverse(), CANDLE_TEST_AT);
  assert.equal(projected.length, 12);
  assert.deepEqual(projected.map(x=>x.at), values.map(x=>x.openTime));
  assert.equal(projected[0].open, 100);
  assert.equal(projected[0].close, 100.5);
  assert.equal(projected[0].high, 102);
  assert.equal(projected[0].low, 99);
  assert.equal(projected[0].volume, 12);
});

test("Observed market projector never draws missing intervals, incomplete bars, future data or invalid prices", () => {
  const values = Array.from({length:12}, (_,i) => candleFixture(i));
  const gap = observedClosedCandles(values.filter((_,i)=>i!==8), CANDLE_TEST_AT);
  assert.equal(gap.length, 3, "last contiguous segment must not connect across missing candle");
  assert.equal(observedClosedCandles([...values.slice(0,-1), candleFixture(11,{closeTime:CANDLE_TEST_AT+500})],CANDLE_TEST_AT).length,11);
  assert.equal(observedClosedCandles([...values.slice(0,-1), candleFixture(11,{high:99})],CANDLE_TEST_AT).length,11);
  assert.equal(observedClosedCandles([...values.slice(0,-1), candleFixture(11,{volume:NaN})],CANDLE_TEST_AT).length,11);
  assert.equal(observedClosedCandles([...values.slice(0,-1), candleFixture(11,{open:-1})],CANDLE_TEST_AT).length,11);
  assert.deepEqual(observedClosedCandles(values,NaN),[]);
  assert.deepEqual(observedClosedCandles([],CANDLE_TEST_AT),[]);
});


test("Unified asset scope stays visible and decision comes before redundant secondary asset universe",()=>{
  const workspace=root("src/components/command/decision-experience.tsx");
  const route=root("src/routes/_shell.app.tsx");
  const css=root("src/components/command/my-veto-command-v3.css");
  assert.match(route,/<UnifiedAssetScope compact\/>/);
  assert.ok(workspace.indexOf('className="decision-command-stage"') < workspace.indexOf('className="decision-universe-console my-veto-alternate-assets"'),"Current decision should come before optional universe switcher");
  assert.match(workspace,/<details className="decision-universe-console my-veto-alternate-assets"/);
  assert.match(css,/\.uas--compact \.uas-tools/);
  assert.match(css,/\.uas--compact \.uas-boundary/);
  assert.match(css,/\.my-veto-alternate-assets > summary/);
});


test("MY VETO first fold has one primary verdict and a condensed status masthead", () => {
  const workspace = root("src/components/command/decision-experience.tsx");
  const styles = root("src/components/command/my-veto-command-v3.css");
  const start = workspace.indexOf("export function DecisionWorkspace()");
  const command = workspace.slice(start);
  assert.match(command, /<header className="my-veto-overview-bar"/);
  assert.ok(command.indexOf('<header className="my-veto-overview-bar"') < command.indexOf('<div className="decision-command-stage">'), "workspace title must precede real decision");
  assert.doesNotMatch(command, /<section className="decision-command-deck"/, "no duplicate decorative headline and verdict above the hero");
  assert.doesNotMatch(command, /<div className="my-veto-brief"/, "no second quote/verdict card");
  assert.match(command, /<DecisionHero snapshot=\{presented\} \/>/);
  assert.match(command, /data-live=\{quoteCurrent\}/);
  assert.match(command, /data-live=\{decisionCurrent\}/);
  assert.match(styles, /@media\(max-width:530px\)/);
  assert.match(styles, /\.my-veto-overview-bar__status/);
});


test("The VETO market cockpit exposes measured OHLC range, window coverage and base-asset volume", () => {
  const trace = root("src/components/command/command-market-trace.tsx");
  const styles = root("src/components/command/my-veto-command-v3.css");
  assert.match(trace, /const observedChangePct = first && last && first\.close > 0/);
  assert.match(trace, /Math\.min\(\.\.\.points\.map\(\(row\) => row\.low\)\)/);
  assert.match(trace, /Math\.max\(\.\.\.points\.map\(\(row\) => row\.high\)\)/);
  assert.match(trace, /observedChangePct\.toFixed\(2\)/);
  assert.match(trace, /data-complete=\{ready && points\.length >= windowHours \* 4\}/);
  assert.match(trace, /<Clock3 size=\{12\}/);
  assert.match(trace, /selected\.volume\)\} \{symbol\}/);
  assert.match(trace, /export const CommandMarketTrace = memo\(CommandMarketTraceView\)/);
  assert.match(styles, /@media\(max-width:420px\)/);
  assert.match(styles, /\.veto-home-trace__range/);
});


test("MY VETO's seven checkpoint pipeline is manually inspectable and never animates stale data as LIVE", () => {
  const pipeline = root("src/components/command/live-intelligence-show.tsx");
  const style = root("src/components/command/live-intelligence-show.css");
  assert.match(pipeline, /const decisionCurrent = snapshot\.isLive && !snapshot\.hydrating/);
  assert.match(pipeline, /const quoteCurrent = snapshot\.priceState === "LIVE" && !snapshot\.hydrating/);
  assert.match(pipeline, /const admission = decisionCurrent \? snapshot\.descriptiveAdmission : null/);
  assert.match(pipeline, /value: decisionCurrent \? stateLabel\(snapshot\.state\) : "UNAVAILABLE"/);
  assert.match(pipeline, /data-current=\{decisionCurrent\}/);
  assert.match(pipeline, /aria-pressed=\{focus === stage\.id\}/);
  assert.match(pipeline, /onClick=\{\(\) => setFocus\(stage\.id\)\}/);
  assert.doesNotMatch(pipeline, /setInterval\(\(\) => \{\s*setFocus/);
  assert.match(style, /\.veto-live-show__beam \{display:none;animation:none;\}/);
  assert.match(style, /\.veto-live-show__stage:focus-visible/);
});


test("MY VETO inspected checkpoint reveals actual measured value, lineage status and full detail", () => {
  const pipeline = root("src/components/command/live-intelligence-show.tsx");
  const style = root("src/components/command/live-intelligence-show.css");
  assert.match(pipeline, /const selectedStage = stages\.find\(\(stage\) => stage\.id === focus\)/);
  assert.match(pipeline, /className="veto-live-show__inspection" aria-live="polite"/);
  assert.match(pipeline, /selectedStage\.value/);
  assert.match(pipeline, /selectedStage\.detail/);
  assert.match(pipeline, /data-tone=\{selectedStage\.tone\}/);
  assert.match(style, /\.veto-live-show__inspection-trust\[data-tone="live"\]/);
  assert.match(style, /@media\(max-width:540px\)/);
});


test("Public hero tabs share one active asset and first-visit onboarding survives the homepage merger",()=>{const pulse=root("src/components/public/public-intelligence.tsx"),home=root("src/routes/index.tsx"),nav=root("src/components/public/public-nav.tsx");assert.match(pulse,/useActiveAsset\(\)/);assert.match(pulse,/observedClosedCandles\(rows, now\)/);assert.match(home,/<UnifiedAssetScope compact \/>/);assert.match(home,/<MarketSourceStatus compact \/>/);assert.match(home,/<VetoFirstVisit replaySignal=\{welcomeReplaySignal\} \/>/);assert.match(nav,/to: "\/app"/);});

test("VETO five-core-workspace terminal surface mounts once without changing data engines", () => {
  const shell = root("src/components/shell/app-shell.tsx");
  const css = root("src/components/shell/veto-terminal-surface.css");
  assert.equal((shell.match(/import "\.\/veto-terminal-surface\.css";/g) ?? []).length, 1);
  for (const scope of [
    ".decision-command-page", ".markets-workspace", ".gods-eye-cockpit",
    ".veto-portfolio-workspace", ".veto-agent-workspace"
  ]) {
    assert.ok(css.includes(scope), "missing terminal visual coverage: " + scope);
  }
  assert.match(css, /\.veto-client-shell \.veto-sidebar/);
  assert.match(css, /\.veto-client-shell \.veto-topbar/);
  assert.match(css, /data-veto-appearance="light"/);
  assert.match(css, /@media \(max-width: 700px\)/);
  assert.match(css, /prefers-reduced-motion:reduce/);
  assert.match(css, /:focus-visible/);
  for (const forbidden of ["fetch(", "riskThreshold", "killSwitch=", "setMode(", "permissionGrant"]) {
    assert.ok(!css.includes(forbidden), "visual layer must not carry domain logic: " + forbidden);
  }
});

test("Command and Portfolio introductions lead to live existing destinations, not dummy actions", () => {
  const command = root("src/routes/_shell.app.tsx");
  const portfolio = root("src/routes/_shell.portfolio.tsx");
  assert.match(command, /className="veto-terminal-intro veto-terminal-intro--command"/);
  assert.match(command, /to="\/gods-eye" className="veto-terminal-intro__action"/);
  assert.match(command, /className="veto-terminal-quicklinks grid/);
  assert.match(command, /<DecisionWorkspace \/>/);
  assert.match(portfolio, /className="veto-terminal-intro veto-terminal-intro--portfolio"/);
  assert.match(portfolio, /to="\/connections" className="veto-terminal-intro__action"/);
  assert.match(portfolio, /to="\/risk" className="veto-terminal-intro__action veto-terminal-intro__action--secondary"/);
  assert.match(portfolio, /<PortfolioObservationBanner \/>/);
  assert.match(portfolio, /<ConsolidatedPortfolio \/> : <UnobservedPortfolio \/>/);
  assert.match(portfolio, /market observations are never presented as your balance or P&L/);
});

test("Markets, God's Eye and Agent retain source-driven decisions and authority controls", () => {
  const markets = root("src/routes/_shell.markets.tsx");
  const eye = root("src/routes/_shell.gods-eye.tsx");
  const agent = root("src/routes/_shell.bots.tsx");
  assert.match(markets, /<DecisionHero snapshot=\{selectedSnapshot\} \/>/);
  assert.match(markets, /<MarketEvidenceTransport snapshot=/);
  assert.match(eye, /<EvidenceStatusBadge status=\{evidenceStatus\}/);
  assert.match(eye, /<EvidenceAtlas snapshots=\{radar.snapshots\}/);
  assert.match(agent, /onClick=\{toggleKill\}/);
  assert.match(agent, /disabled=\{mode === "GUARDED_LIVE"\}/);
  assert.match(agent, /humanAuthority\(effectiveAuthority, ru\)/);
});

test("Command waypoints point to real observed sections and missing history stays honest", () => {
  const source = root("src/components/command/decision-experience.tsx");
  for (const anchor of ["veto-command-market", "veto-command-evidence", "veto-command-personal"]) {
    assert.match(source, new RegExp('href="#' + anchor + '"'));
    assert.match(source, new RegExp('id="' + anchor + '"'));
  }
  assert.match(source, /Only observed events can appear here/);
  assert.match(source, /to="\/runtime" className="veto-command-empty__action"/);
  assert.match(source, /const decisionCurrent = isCurrentDecision\(snapshot, radar\.now\)/);
  assert.match(source, /presentedState === "ENTER_LONG" \|\| presentedState === "ENTER_SHORT"/);
});

test("Agent workflow keeps one intact risk authority chain and names unreliable evidence", () => {
  const source = root("src/routes/_shell.bots.tsx");
  for (const anchor of ["veto-agent-mission", "veto-agent-modes", "veto-agent-paper", "veto-agent-gates"]) {
    assert.match(source, new RegExp('href="#' + anchor + '"'));
    assert.match(source, new RegExp('id="' + anchor + '"'));
  }
  assert.match(source, /const confirmedChecks = gates\.filter\(\(\[, ok\]\) => ok\)\.length/);
  assert.match(source, /not a trading authorization/i);
  assert.match(source, /admissionTrusted \? candidateLabel\(focus\?\.candidate_action, ru\) : \(ru \? "Не подтверждён"/);
  assert.match(source, /marketObserved && market\?\.price/);
  assert.match(source, /aria-pressed=\{selected\}/);
  assert.match(source, /<PaperSessionWorkbench/);
  assert.match(source, /<ServerPaperPortfolio ru=\{ru\} \/>/);
  assert.match(source, /onClick=\{toggleKill\}/);
  assert.match(source, /disabled=\{mode === "GUARDED_LIVE"\}/);
  assert.match(source, /liveTransportAvailable: false/);
  assert.match(source, /liveServerEnabled: false/);
  assert.match(source, /liveArmed: false/);
  assert.doesNotMatch(source, /All current \{mode === "GUARDED_LIVE"/);
});

test("Command and Agent workflow refinement uses compact, keyboard-ready responsive surfaces", () => {
  const shell = root("src/components/shell/app-shell.tsx");
  const css = root("src/components/shell/veto-command-agent-workflow.css");
  assert.match(shell, /import "\.\/veto-command-agent-workflow\.css"/);
  for (const selector of [
    ".veto-command-waypoints", ".veto-agent-workflow-nav", ".veto-agent-readiness",
    ".veto-agent-paper-suite", ".veto-agent-gates-section", ".veto-agent-modes"
  ]) {
    assert.ok(css.includes(selector), selector);
  }
  assert.match(css, /grid-auto-flow:\s*column/);
  assert.match(css, /scroll-snap-type:\s*x proximity/);
  assert.match(css, /scroll-margin-top:/);
  assert.match(css, /data-veto-appearance="light"/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
  assert.match(css, /:focus-visible/);
  assert.doesNotMatch(css, /\.veto-home-method__card/);
});

test("Markets puts searchable real assets ahead of optional research", () => {
  const page = root("src/routes/_shell.markets.tsx");
  for (const anchor of ["veto-markets-decision", "veto-markets-radar", "veto-markets-context", "veto-markets-research"]) {
    assert.match(page, new RegExp('href="#' + anchor + '"'), anchor);
    assert.match(page, new RegExp('id="' + anchor + '"'), anchor);
  }
  assert.ok(page.indexOf('id="veto-markets-decision"') < page.indexOf('id="veto-markets-radar"'));
  assert.ok(page.indexOf('id="veto-markets-radar"') < page.indexOf('id="veto-markets-context"'));
  assert.ok(page.indexOf('id="veto-markets-context"') < page.indexOf('id="veto-markets-research"'));
  assert.match(page, /type="search"\s+autoComplete="off"/);
  assert.match(page, /setQuery\(""\); setActiveClass\("all"\); setOnlyWatched\(false\)/);
  assert.match(page, /onToggle=\{\(event\) => setResearchOpen\(event\.currentTarget\.open\)\}/);
  assert.match(page, /researchOpen && selectedSnapshot \? \(/);
  assert.match(page, /candidateSnapshot\?\.symbol===selected\?candidateSnapshot:null/);
  assert.match(page, /researchOpen \? <p role="status">/);
  assert.doesNotMatch(page, /radar\.bySymbol\[selected\]\s*\?\?\s*radar\.snapshots\[0\]/);
  assert.match(page, /<CanonicalMarketMatrix selected=\{selectedSnapshot\.symbol\}/);
  assert.match(page, /<EvidenceAtlas snapshots=\{radar\.snapshots\}/);
  assert.match(page, /<MarketEvidenceTransport snapshot=\{selectedSnapshot\}/);
  assert.match(page, /<DecisionHero snapshot=\{selectedSnapshot\} \/>/);
});

test("God's Eye never presents an expired snapshot as a current decision", () => {
  const page = root("src/routes/_shell.gods-eye.tsx");
  for (const anchor of ["veto-eye-decision", "veto-eye-models", "veto-eye-sensors", "veto-eye-research"]) {
    assert.match(page, new RegExp('href="#' + anchor + '"'));
    assert.match(page, new RegExp('id="' + anchor + '"'));
  }
  assert.match(page, /isCurrentDecision\(snapshot, now\)/);
  assert.match(page, /presentedState = decisionCurrent \? snapshot\.state : "UNAVAILABLE"/);
  assert.match(page, /data-state=\{presentedState\} data-current=\{decisionCurrent\}/);
  assert.match(page, /decisionActionLabel\(presentedState, ru\)/);
  assert.match(page, /const primaryReason = decisionCurrent && snapshot\.summaryCode/);
  assert.match(page, /<EvidenceStatusBadge status=\{evidenceStatus\}/);
  assert.match(page, /models\.consensus && models\.consensusFresh/);
  assert.match(page, /deepOpen \? \(/);
  assert.match(page, /<EvidenceAtlas snapshots=\{radar\.snapshots\}/);
  assert.match(page, /<RegimeEvolution symbol=\{snapshot\.symbol\}/);
  assert.ok(page.indexOf('id="veto-eye-models"') < page.indexOf('id="veto-eye-research"'));
});

test("Core markets and model desks stay mobile, light-theme and keyboard accessible", () => {
  const shell = root("src/components/shell/app-shell.tsx");
  const css = root("src/components/shell/veto-markets-eye-desk.css");
  assert.match(shell, /import "\.\/veto-markets-eye-desk\.css";/);
  for (const selector of [
    ".veto-markets-waypoints", ".veto-eye-waypoints", ".veto-markets-results",
    ".veto-markets-research-drawer", ".veto-eye-research-drawer", ".gods-eye-consensus"
  ]) {
    assert.ok(css.includes(selector), selector);
  }
  assert.match(css, /scroll-snap-type:x proximity/);
  assert.match(css, /scroll-margin-top:132px/);
  assert.match(css, /data-veto-appearance="light"/);
  assert.match(css, /@media\(max-width:760px\)/);
  assert.match(css, /prefers-reduced-motion:reduce/);
  assert.match(css, /:focus-visible/);
  assert.doesNotMatch(css, /\.veto-home-method__card/);
});

test("Portfolio navigation and evidence summary reflect real account freshness", () => {
  const page = root("src/routes/_shell.portfolio.tsx");
  const consolidated = root("src/components/portfolio/consolidated-portfolio.tsx");
  assert.match(page, /observed\.portfolioEvidenceStatus/);
  assert.match(page, /observed\.freshSources/);
  assert.match(page, /observed\.staleSources/);
  assert.match(page, /data-state=\{status\}/);
  assert.match(page, /hasAccounts \? <ConsolidatedPortfolio \/> : <UnobservedPortfolio \/>/);
  for (const section of ["veto-portfolio-overview", "veto-portfolio-exposure", "veto-portfolio-venues", "veto-portfolio-positions"]) {
    assert.match(page, new RegExp('href="#' + section + '"'));
    assert.match(consolidated, new RegExp('id="' + section + '"'));
  }
  assert.match(consolidated, /Last known/);
  assert.match(consolidated, /venues with snapshots/);
  assert.match(consolidated, /state\.portfolioEvidenceStatus !== "FRESH"/);
});

test("Unobserved portfolio never labels absent evidence as LIVE or VERIFIED", () => {
  const source = root("src/components/portfolio/unobserved-portfolio.tsx");
  const banner = root("src/components/portfolio/portfolio-observation-banner.tsx");
  assert.match(source, /safety\.trustedBySymbol\[row\.symbol\.toUpperCase\(\)\] === true/);
  assert.match(source, /avgSafety == null \? "—" :/);
  assert.match(source, /observedSafety\.length\}/);
  assert.match(source, /weakest\?\.symbol \?\? "—"/);
  assert.match(source, /weakest\?\.verdict \?\? "—"/);
  assert.doesNotMatch(source, /avgSafety == null \? "VERIFIED"/);
  assert.doesNotMatch(source, /observedSafety\.length \|\| "LIVE"/);
  assert.match(banner, /observed\.portfolioEvidenceFresh/);
  assert.match(banner, /LAST KNOWN · FRESHNESS UNVERIFIED/);
  assert.match(banner, /until sources refresh/i);
});

test("Outcome Audit uses actual ledger event and venue counts, not invented confidence scores", () => {
  const page = root("src/routes/_shell.analytics.tsx");
  assert.equal((page.match(/<OutcomeDeskNav ru=\{ru\} observed=\{hasObservedLedger\} \/>/g) ?? []).length, 3);
  assert.match(page, /state\.summary\.eventCount/);
  assert.match(page, /byVenue\.length/);
  assert.match(page, /not a data-completeness score or proof of decision quality/);
  assert.match(page, /SYSTEM CONTEXT · NOT PERSONAL P&L/);
  assert.doesNotMatch(page, /OUTCOME CONFIDENCE/);
  assert.doesNotMatch(page, /data coverage/);
  assert.doesNotMatch(page, /const confidence = Math\.min/);
  assert.doesNotMatch(page, /<Meter value=\{confidence\}/);
  assert.match(page, /<FactorIntelligencePanel \/>/);
  assert.match(page, /performanceByVenue\(state\.events\)/);
  assert.match(page, /performanceByDay\(state\.events\)/);
});

test("Capital/outcomes desk has compact accessible light and mobile presentation", () => {
  const shell = root("src/components/shell/app-shell.tsx");
  const css = root("src/components/shell/veto-capital-outcomes-desk.css");
  assert.match(shell, /import "\.\/veto-capital-outcomes-desk\.css";/);
  for (const selector of [".veto-finance-source-strip", ".veto-finance-nav",
    ".veto-outcome-nav__state", ".portfolio-risk-stage", ".portfolio-infrastructure-stage",
    ".veto-audit-metrics", ".veto-outcomes-ledger-card"]) {
    assert.ok(css.includes(selector), "missing visual scope " + selector);
  }
  assert.match(css, /scroll-snap-type:x proximity/);
  assert.match(css, /scroll-margin-top:134px/);
  assert.match(css, /data-veto-appearance="light"/);
  assert.match(css, /@media\(max-width:760px\)/);
  assert.match(css, /prefers-reduced-motion:reduce/);
  assert.match(css, /:focus-visible/);
});

test("Authenticated mobile VETO has four core destinations and functional More drawer", () => {
  const shell = root("src/components/shell/app-shell.tsx");
  const nav = root("src/components/shell/nav.ts");
  assert.match(shell, /const mobileTabs = authenticated \? PRIMARY_NAV\.slice\(0, 4\) : PUBLIC_NAV/);
  assert.match(shell, /const mobileMoreActive = authenticated && !mobileTabs\.some/);
  assert.match(shell, /authenticated \? "grid-cols-5" : "grid-cols-3"/);
  assert.match(shell, /className="veto-mobile-drawer w-72/);
  assert.match(shell, /onClick=\{\(\) => setMobileNav\(true\)\}/);
  assert.match(shell, /aria-expanded=\{mobileNav\}/);
  assert.match(shell, /aria-current=\{active \? "page" : undefined\}/);
  assert.match(shell, /className=\{cn\(\s*"veto-mobile-more/);
  assert.match(shell, /Открыть все разделы VETO/);
  const core = nav.slice(nav.indexOf("export const PRIMARY_NAV"),nav.indexOf("export const PUBLIC_NAV"));
  const destinations = ["/app","/markets","/portfolio","/bots"].map(p=>core.indexOf('to: "'+p+'"'));
  assert.ok(destinations.every((n,i)=>n>=0 && (i===0 || n>destinations[i-1])));
  assert.match(nav, /to: "\/paper-trading"/);
  assert.match(nav, /to: "\/research-terminal"/);
  assert.match(nav, /to: "\/analytics"/);
  assert.match(nav, /to: "\/eye"/);
});

test("Terminal remains keyboard-ready and light-mode mobile drawer works outside root portal", () => {
  const shell = root("src/components/shell/app-shell.tsx");
  const css = root("src/components/shell/veto-shell-final-polish.css");
  assert.match(shell, /import "\.\/veto-shell-final-polish\.css";/);
  assert.match(shell, /className="veto-skip-link" href="#veto-main-content"/);
  assert.match(shell, /id="veto-main-content" tabIndex=\{-1\}/);
  assert.match(shell, /Ctrl \/ ⌘ K/);
  assert.match(css, /html\[data-veto-appearance="light"\] \.veto-mobile-drawer/);
  assert.match(css, /env\(safe-area-inset-bottom,0px\)/);
  assert.match(css, /:focus-visible/);
  assert.match(css, /@media\s*\(max-width:600px\)/);
  assert.match(css, /prefers-reduced-motion:reduce/);
  assert.doesNotMatch(css, /\.veto-home-method__card/);
});

test("God's Eye asset switcher is real toggle-button group, not orphaned ARIA tabs", () => {
  const source = root("src/routes/_shell.gods-eye.tsx");
  assert.match(source, /className="gods-eye-universe-rail" role="group"/);
  assert.match(source, /aria-pressed=\{symbol === item\.symbol\}/);
  assert.doesNotMatch(source, /className="gods-eye-universe-rail" role="tablist"/);
  assert.doesNotMatch(source, /aria-selected=\{symbol === item\.symbol\}/);
  assert.match(source, /onClick=\{\(\) => setSymbol\(item\.symbol\)\}/);
  assert.match(source, /isCurrentDecision\(snapshot, now\)/);
});

test("VETO Eye renames the former God's Eye UI without changing its route or risk authority", () => {
  const page = root("src/routes/_shell.gods-eye.tsx");
  const nav = root("src/components/shell/nav.ts");
  const i18n = root("src/lib/i18n.tsx");
  const wayfinder = root("src/components/shared/workspace-wayfinder.tsx");
  assert.match(page, /createFileRoute\("\/_shell\/gods-eye"\)/);
  assert.match(page, /title: "VETO Eye — World Intelligence"/);
  assert.match(nav, /labelKey: "godsEye", fallback: "VETO Eye", to: "\/eye"/);
  assert.match(i18n, /godsEye: \{ en: "VETO Eye", ru: "VETO Eye" \}/);
  assert.match(wayfinder, /VETO Eye · World & Evidence/);
  assert.match(page, /isCurrentDecision\(snapshot, now\)/);
  assert.match(page, /presentedState = decisionCurrent \? snapshot\.state : "UNAVAILABLE"/);
  assert.match(page, /models\.consensus && models\.consensusFresh/);
  assert.match(page, /<EvidenceAtlas snapshots=\{radar\.snapshots\}/);
  assert.match(page, /<EvidenceStatusBadge status=\{evidenceStatus\}/);
});

test("VETO Eye globe is mounted before model cockpit and never presents static hubs as live incidents", () => {
  const page = root("src/routes/_shell.gods-eye.tsx");
  const earth = root("src/components/world/veto-world-eye.tsx");
  const land = root("src/components/world/veto-earth-land.ts");
  assert.match(page, /import \{ VetoWorldEye \} from "@\/components\/world\/veto-world-eye"/);
  assert.match(page, /<VetoWorldEye[\s\S]*?decisionCurrent=\{decisionCurrent\}/);
  assert.match(page, /href="#veto-eye-world"/);
  assert.ok(page.indexOf("<VetoWorldEye") < page.indexOf('className="gods-eye-cockpit veto-ds-workspace-hero"'));
  assert.match(earth, /WORLD_LAND_RINGS/);
  assert.match(land, /Natural Earth \(public domain\)/);
  assert.match(land, /static geography/i);
  assert.match(earth, /NASA \/ USGS · OBSERVED EVENTS/);
  assert.match(earth, /<WorldEventsDesk/);
  assert.match(earth, /not a trade, capital flow or verified event/);
  assert.match(earth, /decisionCurrent\?decisionLabel:/);
  assert.match(earth, /onPointerMove=\{move\}/);
  assert.match(earth, /onClick=\{reset\}/);
  assert.match(earth, /aria-pressed=\{selected===hub\.id\}/);
  assert.match(earth, /prefers-reduced-motion: reduce/);
  assert.doesNotMatch(earth, /fetch\(/);
  assert.doesNotMatch(earth, /Math\.random\(/);
  assert.doesNotMatch(earth, /setKillSwitch|sendOrder|tradeAuthorization/);
});

test("World scene is responsive, accessible and supports light appearance without paid map APIs", () => {
  const css=root("src/components/world/veto-world-eye.css");
  for (const selector of [".veto-world-eye__stage", ".veto-world-eye__controls",
    ".veto-world-eye__city-list", ".veto-world-eye__market", ".veto-world-eye__focus"
  ]) assert.ok(css.includes(selector), selector);
  assert.match(css, /@media \(max-width:740px\)/);
  assert.match(css, /@media \(max-width:440px\)/);
  assert.match(css, /data-veto-appearance="light"/);
  assert.match(css, /:focus-visible/);
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.doesNotMatch(css, /cesium|mapbox|access_token|apiKey/i);
});

test("VETO Eye has a standalone public route with real globe, public navigation and no auth gate", () => {
  const eye = root("src/routes/eye.tsx");
  const globe = root("src/components/world/veto-world-eye.tsx");
  const rootRoute = root("src/routes/__root.tsx");
  const shell = root("src/routes/_shell.tsx");
  assert.match(eye, /createFileRoute\("\/eye"\)/);
  assert.match(eye, /<PublicNav \/>/);
  assert.match(eye, /<VetoWorldEye[\s\S]*?publicMode/);
  assert.match(eye, /id="veto-eye-public-main"/);
  assert.match(eye, /World Intelligence/);
  assert.match(eye, /on account or sign-in required|no account or sign-in required/);
  assert.doesNotMatch(eye, /useVetoSession|useVetoShellSession|useMultimodelLive|useDecisionRadar|useConsolidatedAccounts|ProtectedRoute/);
  assert.match(globe, /publicMode\?:boolean/);
  assert.match(globe, /publicMode \? \(/);
  assert.match(globe, /<WorldEventsDesk/);
  assert.match(globe, /<WorldPolicyDesk/);
  assert.match(rootRoute, /!chartsProductSite&&pathname!=="\/eye"\?<CloudMemoryHydrator\/>:null/);
  assert.match(shell, /pathname === "\/gods-eye" && !auth\.authenticated/);
  assert.match(shell, /<Navigate to="\/eye" replace \/>/);
  assert.ok(shell.indexOf('pathname === "/gods-eye" && !auth.authenticated') <
    shell.indexOf("if (auth.loading)"), "guest redirection must precede auth spinner");
});

test("Public VETO Eye is discoverable from public navigation and home, while private workspaces stay gated", () => {
  const nav = root("src/components/public/public-nav.tsx");
  const sidebar = root("src/components/shell/nav.ts");
  const shell = root("src/components/shell/app-shell.tsx");
  const home = root("src/routes/index.tsx");
  const css = root("src/components/public/veto-public-eye.css");
  assert.match(nav, /to: "\/eye", label: "VETO Eye"/);
  assert.match(sidebar, /labelKey: "godsEye", fallback: "VETO Eye", to: "\/eye"/);
  assert.match(shell, /paths: \["\/explore", "\/eye", "\/fio"/);
  assert.match(home, /to="\/eye"/);
  assert.match(css, /\.veto-public-eye-intro/);
  assert.match(css, /\.veto-public-eye-bottom/);
  assert.match(css, /max-width:680px/);
  assert.match(css, /data-veto-appearance="light"/);
  assert.match(shell, /<CommandPalette/);
  assert.match(root("src/routes/_shell.tsx"), /if \(!auth\.authenticated\)/);
  assert.match(root("src/routes/_shell.gods-eye.tsx"), /isCurrentDecision\(snapshot, now\)/);
  assert.match(root("src/routes/_shell.gods-eye.tsx"), /<EvidenceAtlas snapshots=\{radar\.snapshots\}/);
});


test("QRE shared workspaces use theme-resolved navigation and bounded focus without changing evidence tones",()=>{
 const css=root("src/veto-design-system.css"),light=root("src/veto-light-appearance.css");
 for(const token of ["nav-surface","nav-elevated","nav-line","nav-accent","motion"])assert.ok(css.includes("--veto-ds-"+token+":"));
 assert.match(css,/linear-gradient\(180deg, var\(--veto-ds-nav-elevated\), var\(--veto-ds-nav-surface\)\)/);
 assert.match(css,/\.veto-ds-wayfinder \{[\s\S]*?var\(--veto-ds-nav-surface\);/);
 assert.match(css,/\.veto-ds-wayfinder__identity \{ flex-wrap: wrap; white-space: normal; \}/);
 assert.match(css,/outline-offset: -3px;/);
 const scope=light.split("/* QRE: product navigation only.")[1];
 assert.match(scope,/html\[data-veto-appearance="light"\] \.veto-client-shell :is\(\.veto-ds-wayfinder,\.veto-ds-journey-nav\)/);
 assert.match(scope,/--veto-ds-nav-accent: #681a2b;/);
 assert.doesNotMatch(scope,/--veto-ds-(positive|negative|caution|evidence):|\.veto-public-home|\.recharts/);
});
