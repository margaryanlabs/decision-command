import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { resolveVetoSpace, primaryVetoDestination, matchesWorkspacePath } from "../src/domain/veto-workspace-taxonomy.ts";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const nav = read("src/components/shell/nav.ts");
const shell = read("src/components/shell/app-shell.tsx");
const css = read("src/components/shell/veto-unified-noir.css");
const now = read("src/routes/_shell.app.tsx");
const academy = read("src/routes/academy.tsx");
const publicNav = read("src/components/public/public-nav.tsx");
const publicCss = read("src/components/public/veto-public-unified-noir.css");
const taxonomy = read("src/domain/veto-workspace-taxonomy.ts");
const workspaceSurfaces = read("src/components/shared/veto-unified-workspace-surfaces.css");
const researchTerminal = read("src/components/research/unified-research-terminal.tsx");
const marketsRoute = read("src/routes/_shell.markets.tsx");
const portfolioRoute = read("src/routes/_shell.portfolio.tsx");
const researchRoute = read("src/routes/research-terminal.tsx");
const eyeRoute = read("src/routes/eye.tsx");

function destinations(registry) {
  const rx = new RegExp("export const " + registry + ": NavItem\\[\\] = \\[([\\s\\S]*?)\\];");
  const block = nav.match(rx);
  assert.ok(block, "missing " + registry);
  return [...block[1].matchAll(/to:\s*"(\/[^"]+)"/g)].map((m) => m[1]);
}

test("Unified Noir teaches exactly six distinct top-level VETO spaces", () => {
  assert.deepEqual(destinations("PRIMARY_NAV"), [
    "/app", "/markets", "/eye", "/research-terminal", "/academy", "/portfolio",
  ]);
  assert.ok(!destinations("PRIMARY_NAV").includes("/bots"), "Agents belong in specialist tools");
  assert.ok(!destinations("PRIMARY_NAV").includes("/paper-trading"), "Paper trading belongs in tools");
  const second = destinations("SECONDARY_NAV");
  assert.ok(second.includes("/bots"));
  assert.ok(second.includes("/paper-trading"));
  assert.ok(!second.includes("/eye"), "Eye must not be duplicated as a specialist destination");
  assert.equal(new Set([...destinations("PRIMARY_NAV"), ...second]).size,
    destinations("PRIMARY_NAV").length + second.length,
    "primary and specialist navigation must have distinct routes");
});

test("public users can reach Academy and Eye; guarded workspaces keep their real access boundary", () => {
  assert.deepEqual(destinations("PUBLIC_NAV"), ["/markets","/eye","/research-terminal","/academy"]);
  const links = ["/live","/markets","/eye","/research-terminal","/academy","/app"];
  let lastIndex = -1;
  for (const path of links) {
    const current = publicNav.indexOf('to: "' + path + '"');
    assert.ok(current > lastIndex, "public navigation must share six-space order: " + path);
    lastIndex = current;
  }
  assert.ok(publicNav.indexOf('to: "/data"') > publicNav.indexOf("const additional ="),
    "Data belongs in specialist, not the six primary spaces");
  assert.match(academy, /createFileRoute\("\/academy"\)/);
  assert.match(shell, /authenticated \? PRIMARY_NAV : PUBLIC_NAV/);
  const gate = read("src/routes/_shell.tsx");
  assert.match(gate, /if \(!auth\.authenticated\)/);
  assert.match(gate, /<PrivateAccessGateway pathname=\{pathname\} \/>/);
  assert.doesNotMatch(shell, /setAuthenticated\(true\)|bypassAuthentication/);
});

test("six visual contexts preserve segment boundaries, domain routing and private roles", () => {
  const routes = {
    "/app":"now", "/markets":"markets", "/asset/ETH":"markets",
    "/eye":"eye", "/gods-eye":"eye", "/research-terminal":"research",
    "/alpha-factory":"research", "/academy":"academy", "/academy/book":"academy",
    "/portfolio":"my-veto", "/bots":"my-veto", "/paper-trading":"my-veto",
    "/risk":"my-veto", "/profile":"my-veto",
  };
  for (const [path, expected] of Object.entries(routes)) {
    assert.equal(resolveVetoSpace(path), expected, path);
  }
  assert.equal(matchesWorkspacePath("/markets-old", "/markets"),false);
  assert.equal(resolveVetoSpace("/markets-old"),"now");
  assert.match(taxonomy, /Unified Noir only defines presentation context, not access authorization/);
  assert.match(shell, /data-veto-space=\{resolveVetoSpace\(pathname\)\}/);
  assert.match(shell, /const spaceLabel = locale === "ru"/);
  assert.match(shell, /activePrimaryDestination \? spaceLabel : modeLabel/);

});

test("nested routes activate their parent space without inventing a selected tab", () => {
  for (const [route, parent] of Object.entries({
    "/app":"/app", "/markets":"/markets", "/asset/BTC":"/markets",
    "/gods-eye":"/eye", "/eye":"/eye",
    "/research-terminal":"/research-terminal", "/alpha-factory":"/research-terminal",
    "/research-ops":"/research-terminal", "/frontier":"/research-terminal",
    "/academy/book":"/academy", "/portfolio":"/portfolio",
    "/paper-trading":"/portfolio", "/bots":"/portfolio",
    "/risk":"/portfolio", "/terminal/BTC":"/markets",
  })) {
    assert.equal(primaryVetoDestination(route), parent, route);
  }
  for (const route of ["/system-status", "/runtime", "/operator-today", "/markets-old", "/risk-check"]) {
    assert.equal(primaryVetoDestination(route), null, route);
  }
  assert.match(shell, /const activePrimaryDestination = primaryVetoDestination\(pathname\)/);
  assert.match(shell, /tab\.to === activePrimaryDestination/);
});

test("mobile has four reachable quick links, one real drawer, and no duplicate asset selector on NOW", () => {
  assert.match(shell, /authenticated \? MOBILE_PRIMARY_NAV : PUBLIC_NAV/);
  assert.match(shell, /authenticated \? "grid-cols-5" : "grid-cols-4"/);
  assert.match(shell, /onClick=\{\(\) => setMobileNav\(true\)\}/);
  assert.match(shell, /className="veto-mobile-drawer flex h-\[100dvh\]/);
  assert.match(shell, /flex-col overflow-hidden border-white/);
  assert.match(shell, /shrink-0 items-center border-b border-white/);
  assert.match(shell, /overflow-y-auto px-2\.5 py-5/);
  assert.match(nav, /export const MOBILE_PRIMARY_NAV: NavItem\[\]/);
  assert.match(nav, /\[PRIMARY_NAV\[0\], PRIMARY_NAV\[1\], PRIMARY_NAV\[2\], PRIMARY_NAV\[5\]\]/);
  assert.match(shell, /MOBILE_PRIMARY_NAV,/);
  assert.match(shell, /const MOBILE_TAB_CAPTIONS:/);
  assert.match(shell, /"\/research-terminal": \{ ru: "Наука", en: "Research" \}/);
  assert.match(shell, /compactMobileTabLabel\(tab\.to, locale, label\)/);
  assert.match(shell, /aria-label=\{label\}/);
  assert.match(shell, /aria-current=\{matchesWorkspacePath\(pathname, tab\.to\) \? "page" : undefined\}/);
  assert.match(shell, /data-space-active=\{active \? "true" : undefined\}/);
  assert.match(css, /a\[data-space-active="true"\]/);



  assert.match(shell, /<SidebarBody[\s\S]*?onNavigate=\{\(\) => setMobileNav\(false\)\}/);
  assert.match(css, /data-veto-space="now"\] \.veto-topbar \.veto-mobile-asset \{display:none\}/);
  assert.match(css, /env\(safe-area-inset-bottom/);
});

test("public six-space More drawer closes on navigation, Escape and outside taps", () => {
  assert.match(publicNav, /const desktopMoreRef = useRef<HTMLDetailsElement>\(null\)/);
  assert.match(publicNav, /const mobileMoreRef = useRef<HTMLDetailsElement>\(null\)/);
  assert.match(publicNav, /ref=\{desktopMoreRef\}/);
  assert.match(publicNav, /ref=\{mobileMoreRef\}/);
  assert.match(publicNav, /\}, \[pathname\]\)/);
  assert.match(publicNav, /event\.key === "Escape"/);
  assert.match(publicNav, /document\.addEventListener\("pointerdown", onOutsidePointer\)/);
  assert.match(publicNav, /document\.removeEventListener\("pointerdown", onOutsidePointer\)/);
  assert.equal((publicNav.match(/trackNav\(item\.key\); closeMore\(\);/g) ?? []).length, 2);
  assert.match(publicNav, /min-\[1440px\]:flex/);
  assert.match(publicNav, /min-\[1440px\]:hidden/);
});

test("Academy-inspired palette is centralized, reduced-motion and light-theme aware", () => {
  assert.match(academy, /bg-\[#050607\]/);
  assert.match(academy, /#ff553d/);
  assert.match(css, /--veto-noir-base:#050607/);
  assert.match(css, /--veto-noir-ink:#f3f3f1/);
  assert.match(css, /--veto-noir-coral:#ff553d/);
  assert.match(publicNav, /veto-public-unified-noir\.css/);
  assert.match(publicCss, /\.veto-public-eye-shell,\.veto-research-terminal/);
  assert.match(publicCss, /#050607/);
  assert.match(publicCss, /#ff553d/);
  assert.match(css, /data-veto-appearance="light"/);
  assert.match(css, /prefers-reduced-motion:reduce/);
  assert.match(css, /:focus-visible/);
  assert.doesNotMatch(css, /Math\.random|simulated.*signal|fake.*confidence/i);
});

test("all four independent workspaces load a consistent Academy-derived surface theme", () => {
  for (const [name, route] of [
    ["Markets", marketsRoute], ["My VETO", portfolioRoute],
    ["Research", researchRoute], ["Eye", eyeRoute],
  ]) {
    assert.match(route, /import "@\/components\/shared\/veto-unified-workspace-surfaces\.css"/, name);
  }
  for (const selector of [
    '.veto-client-shell[data-veto-space="markets"]',
    '.veto-client-shell[data-veto-space="my-veto"]',
    '.veto-research-terminal',
    '.veto-public-eye-shell',
  ]) assert.ok(workspaceSurfaces.includes(selector), selector);
  for (const color of ["#050607", "#f3f3f1", "#ff553d"]) {
    assert.ok(workspaceSurfaces.includes(color), color);
  }
  assert.match(workspaceSurfaces, /html:not\(\[data-veto-appearance="light"\]\)/);
  assert.match(workspaceSurfaces, /prefers-reduced-motion:reduce/);
  assert.doesNotMatch(workspaceSurfaces, /display:none|visibility:hidden|fake.*signal|Math\.random/i);
});

test("Research tablist supports roving focus and arrow/Home/End while retaining deep-link state", () => {
  assert.match(researchTerminal, /role="tablist"/);
  assert.match(researchTerminal, /role="tab" aria-selected=\{workspace===row\.id\}/);
  assert.match(researchTerminal, /tabIndex=\{workspace===row\.id \? 0 : -1\}/);
  assert.match(researchTerminal, /onKeyDown=\{onResearchTabKeyDown\}/);
  assert.match(researchTerminal, /nextResearchTab\(workspace, event\.key\)/);
  assert.match(researchTerminal, /event\.preventDefault\(\)/);
  assert.match(researchTerminal, /\?\.focus\(\)/);
  assert.match(researchTerminal, /window\.history\.replaceState/);
  assert.match(researchTerminal, /role="tabpanel" aria-labelledby=\{"vrt-tab-"/);
});

test("NOW lazily mounts advanced sections but honors external hash deep links", () => {
  assert.match(now, /const advancedRef = useRef<HTMLDetailsElement>\(null\)/);
  assert.match(now, /ref=\{advancedRef\} className="workspace-disclosure/);
  assert.match(now, /window\.addEventListener\("hashchange", openLinkedSection\)/);
  assert.match(now, /window\.removeEventListener\("hashchange", openLinkedSection\)/);
  assert.match(now, /advancedRef\.current\.open = true/);
  assert.match(now, /setAdvancedOpen\(true\)/);
  assert.match(now, /document\.getElementById\(hash\)\?\.scrollIntoView/);
  assert.match(now, /\{advancedOpen && \(/);
  assert.match(css, /scroll-margin-top:calc\(88px/);
});

test("NOW stays decision-first, with actual DecisionWorkspace and specialist panels intact", () => {
  assert.match(now, /className="veto-now-masthead"/);
  assert.match(now, /<DecisionWorkspace\s*\/>/);
  assert.match(now, /<UnifiedAssetScope compact\s*\/>/);
  assert.match(now, /<InstitutionalCommand\s*\/>/);
  assert.match(now, /<DecisionEntry\s*\/>/);
  assert.match(now, /<ContextualAiActions\s*\/>/);
  assert.match(now, /<LiveIntelligenceShow\s*\/>/);
  assert.match(now, /to="\/academy"/);
  assert.match(now, /to="\/eye"/);
  assert.match(css, /my-veto-command-v3 \.decision-command-stage/);
});
