import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { measureTextContrast } from "../src/lib/light-contrast-guard.ts";

const file = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("VETO exposes one persistent appearance control across public and private routes", () => {
  const root = file("src/routes/__root.tsx");
  const toggle = file("src/components/system/veto-appearance-toggle.tsx");
  assert.match(root, /<VetoAppearanceToggle \/>/);
  assert.match(root, /veto-intelligence-appearance/);
  assert.match(root, /vetoLightAppearanceCss/);
  assert.match(root, /suppressHydrationWarning/);
  assert.match(toggle, /aria-pressed/);
  assert.match(toggle, /aria-label/);
  assert.match(toggle, /localStorage\.setItem/);
  assert.match(toggle, /window\.addEventListener\("storage"/);
});

test("VETO light theme preserves evidence semantics, charts and accessible focus", () => {
  const css = file("src/veto-light-appearance.css");
  for (const token of ["--background", "--foreground", "--surface", "--pos", "--neg", "--warn"]) {
    assert.ok(css.includes(token), `missing semantic token ${token}`);
  }
  assert.match(css, /html\[data-veto-appearance="light"\]/);
  assert.match(css, /\.veto-sidebar/);
  assert.match(css, /\.veto-public-nav/);
  assert.match(css, /\.veto-appearance-toggle:focus-visible/);
  assert.doesNotMatch(css, /filter:\s*invert\(/i, "never invert financial charts or market-state colors");
});

test("Light VETO charts keep market glyph colors while shared panels use light semantic tokens", () => {
  const stylesheet = file("src/veto-light-appearance.css");
  for (const token of ["--veto-shell-bg", "--veto-card", "--veto-panel", "--veto-ink", "--veto-line"]) {
    assert.ok(stylesheet.includes(token), "Missing light appearance token: " + token);
  }
  assert.ok(!stylesheet.includes('[class*="text-white"]'), "Unsafe blanket text selector");
  assert.ok(stylesheet.includes('[class~="min-h-screen"][class*="bg-[#0"]'), "Only full-page root backgrounds may be recolored");
  assert.ok(stylesheet.includes(".tv-lightweight-charts"));
  assert.ok(stylesheet.includes("background: var(--primary) !important"));
});

test("mobile landing remains legible after switching to light canvas", () => {
  const hero = file("src/components/public/veto-home-hero.css");
  const nav = file("src/components/public/public-nav-v2.css");
  const page = file("src/routes/index.tsx");
  const light = 'html[data-veto-appearance="light"]';
  for (const cls of [
    ".veto-home-hero__eyebrow",
    ".veto-home-hero__name",
    ".veto-home-hero__statement",
    ".veto-home-hero__statement em",
    ".veto-home-hero__description",
    ".veto-home-hero__actions > a:nth-child(2)",
    ".veto-home-hero__note",
    ".veto-home-method__card",
  ]) {
    assert.ok(hero.includes(light + " " + cls), "missing scoped light hero contrast: " + cls);
  }
  for (const cls of [
    ".veto-public-nav",
    ".veto-public-nav__brand",
    ".veto-public-nav__mobile",
    ".veto-public-nav__quick",
    ".veto-public-nav__drawer",
    ".veto-public-nav__cta",
  ]) {
    assert.ok(nav.includes(cls), "missing light nav control: " + cls);
  }
  assert.ok(nav.includes('--foreground: #17212e'), "nav must not inherit a white foreground");
  assert.ok(hero.includes('.veto-market-pulse--theatre'), "preserve the chart's dark plotting background");
  assert.ok(page.includes("veto-home-hero__statement"), "tested hero component is mounted on /");
  assert.ok(page.includes("veto-home-hero__actions"), "tested CTAs are mounted on /");
});

test("verified light palette meets contrast for body copy, hero and CTA", () => {
  const luminance = (hex) => {
    const parts = hex.replace("#", "").match(/../g).map(x => parseInt(x, 16) / 255);
    const [r, g, b] = parts.map(x => x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4);
    return .2126 * r + .7152 * g + .0722 * b;
  };
  const contrast = (a, b) => {
    const x = luminance(a), y = luminance(b);
    return (Math.max(x, y) + .05) / (Math.min(x, y) + .05);
  };
  const checks = [
    ["#17212e", "#f5f7fb"],
    ["#45576b", "#f5f7fb"],
    ["#425267", "#f5f7fb"],
    ["#536579", "#f5f7fb"],
    ["#a92f27", "#f5f7fb"],
    ["#220d0a", "#ef6552"],
  ];
  for (const [foreground, background] of checks) {
    assert.ok(contrast(foreground, background) >= 4.5, foreground + " on " + background + " must pass WCAG AA");
  }
});

test("theme switch is docked in both VETO navigation bars, with a standalone-page fallback", () => {
  const pub = file("src/components/public/public-nav.tsx");
  const app = file("src/components/shell/app-shell.tsx");
  const root = file("src/routes/__root.tsx");
  const css = file("src/veto-light-appearance.css");
  assert.match(pub, /<VetoAppearanceToggle\s*\/>/);
  assert.match(app, /<VetoAppearanceToggle\s*\/>/);
  assert.match(root, /className="veto-appearance-fallback"/);
  assert.match(css, /body:has\(\.veto-topbar, \.veto-public-nav\) \.veto-appearance-fallback/);
  assert.doesNotMatch(css, /bottom:\s*calc\(86px/);
});

test("full-screen public-route canvases are recolored without chart inversion", () => {
  const css = file("src/veto-light-appearance.css");
  assert.match(css, /\[class~="min-h-screen"\]\[class\*="bg-\[#0"\]/);
  assert.match(css, /\.veto-research-detail/);
  assert.match(css, /\.veto-pricing-page/);
  assert.match(css, /\.veto-auth-page/);
  assert.match(css, /\.veto-public-agent-page/);
});

test("every Academy variant has scoped white-mode introductory typography", () => {
  const css = file("src/veto-light-appearance.css");
  for (const page of [
    "academy","academy.book","academy.discovery","academy.evidence",
    "academy.falsification","academy.foundation","academy.professional",
    "academy.quantitative"
  ]) {
    const source = file("src/routes/" + page + ".tsx");
    assert.match(source, /veto-academy-theme-page/);
  }
  assert.match(css, /\.veto-academy-theme-page/);
  assert.match(css, /> section:first-of-type > div:first-child/);
});

test("Light-theme visibility guard scans rendered VETO routes and restores dark-theme text", () => {
  const guard = file("src/lib/light-contrast-guard.ts");
  const root = file("src/routes/__root.tsx");
  assert.match(root, /installLightContrastGuard\("data-veto-appearance"\)/);
  assert.match(guard, /getComputedStyle/);
  assert.match(guard, /contrast\(finalForeground, backdrop\) >= targetRatio/);
  assert.match(guard, /px >= 24.*\? 3 : 4\.5/);
  assert.match(guard, /HTMLInputElement/);
  assert.match(guard, /gradientText/);
  assert.match(guard, /\.veto-market-pulse--theatre/);
  assert.match(guard, /\.recharts-wrapper/);
  assert.match(guard, /themeObserver\.disconnect/);
  assert.match(guard, /restore\(\)/);
});

test("computed contrast detection flags white-on-white but preserves white-on-dark", () => {
  assert.ok((measureTextContrast("#ffffff", "#ffffff") ?? 99) < 1.01);
  assert.ok((measureTextContrast("#f5f7fb", "#0a1018") ?? 0) > 14);
  assert.ok((measureTextContrast("#17212e", "#ffffff") ?? 0) > 13);
  assert.ok((measureTextContrast("rgba(255,255,255,.08)", "#ffffff") ?? 99) < 1.3);
  assert.equal(measureTextContrast("invalid", "#ffffff"), null);
});

test("VETO light numeric tokens show market prices and directional percentages", () => {
  const markets = file("src/components/public/public-live-v2.css");
  const paper = file("src/components/agent/paper-appearance.css");
  for (const selector of [
    ".veto-now-asset-market b", 'small[data-direction="up"]',
    'small[data-direction="down"]', ".veto-home-trace__range strong",
    ".veto-home-trace__range strong[data-sign=\"up\"]",
    ".veto-home-trace__range strong[data-sign=\"down\"]",
  ]) {
    assert.ok(markets.includes(selector), "Invisible market figure risk: " + selector);
  }
  assert.match(paper, /html\[data-veto-appearance="light"\] \.veto-paper-arena \.paper-price-positive/);
  assert.match(paper, /html\[data-veto-appearance="light"\] \.veto-paper-arena \.paper-price-negative/);
  assert.match(markets, /font-variant-numeric:tabular-nums/);
});


test("QRE premium workspace controls preserve visible selection, theme focus and touch targets",()=>{
 const ai=file("src/components/ai/veto-ai-dialogue.css");
 assert.ok(ai.includes(".vai button[aria-pressed=true]:not(:disabled){border-color:var(--vai-focus)"));
 assert.ok(ai.includes(".vai .vai-research-mode button[aria-pressed=true]:not(:disabled){background:var(--vai-accent);color:#fff;border-color:#fff"));
 for(const [path,root] of [["src/components/markets/veto-invest-filings.css","veto-invest-filings"],["src/components/markets/veto-portfolio-what-if.css","veto-portfolio-what-if"]]){
  const css=file(path);
  assert.ok(css.includes("."+root+"{--qre-control-line:var(--veto-ds-research-line-dark,#787780);--qre-control-focus:var(--veto-ds-research-focus-dark,#efc9d1)}"));
  assert.ok(css.includes('html[data-veto-appearance="light"] .'+root+'{--qre-control-line:var(--veto-ds-research-line-light,#827b83);--qre-control-focus:var(--veto-ds-research-focus-light,#681a2b)}'));
  assert.ok(css.includes("outline:2px solid var(--qre-control-focus)"));
  assert.ok(css.includes("min-height:var(--veto-ds-research-touch,44px)"));
  assert.ok(css.includes("font-size:16px"));
  assert.ok(css.includes("transition:none!important"));
 }
 const ledger=file("src/components/markets/veto-portfolio-ledger.css");
 assert.ok(ledger.includes("li>div>a{display:flex;align-items:center;min-height:44px}"));
 for(const [fg,bg] of [["#787780","#0a0a0c"],["#787780","#151517"],["#827b83","#ffffff"],["#827b83","#f5f7fb"],["#efc9d1","#151517"],["#681a2b","#ffffff"],["#ffffff","#681a2b"]]){
  assert.ok((measureTextContrast(fg,bg)??0)>=3,fg+" on "+bg);
 }
});
