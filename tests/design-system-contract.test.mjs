import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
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
  assert.equal(links.at(-2), "vetoDesignSystemCss");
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
  assert.match(landing, /s && s\.isLive && s\.updatedAt > 0/);
  assert.match(live, /snapshot\.priceState === "LIVE"/);
  assert.match(live, /snapshot\.priceState === "STALE"/);
  assert.match(live, /snapshot\.isLive \? decisionActionLabel/);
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
  assert.match(source, /c\.closeTime <= now/);
  assert.match(source, /verified\.every\(\(c, i\)/);
  assert.match(source, /status: contiguous \? "OBSERVED" : "UNAVAILABLE"/);
  assert.match(source, /series\.symbol === symbol \? series\.closes : \[\]/);
  assert.match(source, /No continuous verified series\. No synthetic chart\./);
  assert.match(chartCss, /veto-theatre-trail__chart/);
  assert.match(chartCss, /veto-theatre-trail__empty/);
});
