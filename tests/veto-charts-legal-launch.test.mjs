import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  clearOptionalAnalyticsHistory,
  readLocalProductEvents,
  readOptionalAnalyticsConsent,
  setOptionalAnalyticsConsent,
  trackProductEvent,
} from "../src/lib/product-analytics.ts";
import {
  VETO_CHART_STORAGE_KEYS, collectChartBrowserData, removeChartBrowserData,
} from "../src/domain/veto-charts-local-data.ts";

const source = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("VETO Charts has separate accessible Terms, Privacy, Risk, Billing, Refund and Support pages", () => {
  const doc = source("src/components/charts/veto-charts-legal.tsx");
  const links = source("src/components/charts/veto-charts-legal-links.tsx");
  const css = source("src/components/charts/veto-charts-legal.css");
  for (const [path, kind] of [
    ["terms", "terms"],
    ["privacy", "privacy"],
    ["risk-disclosure", "risk"],
    ["billing-policy", "billing"],
    ["refund-policy", "refund"],
    ["support", "support"],
  ]) {
    const route = source("src/routes/" + path + ".tsx");
    assert.match(route, new RegExp('createFileRoute\\("/' + path + '"\\)'));
    assert.ok(route.includes('kind="' + kind + '"'));
    assert.ok(links.includes('href:"/' + path + '"'));
  }
  assert.match(doc, /Terms of use/);
  assert.match(doc, /Политика конфиденциальности/);
  assert.match(doc, /Financial risk disclosure/);
  assert.match(doc, /Help and contact/);
  assert.match(doc, /Pre-launch edition/);
  assert.match(doc, /Sales open after the seller disclosure and billing terms are approved/);
  assert.match(doc, /CHARTS_PAYMENT_SUPPORT/);
  assert.match(doc, /margaryanlabs@gmail.com/);
  assert.match(css, /@media\(max-width:720px\)/);
  assert.match(css, /focus-visible/);
  const chart = source("src/components/charts/veto-charts-experience.tsx");
  assert.match(chart, /<VetoLegalLinks ru=\{ru\} compact \/>/);
  assert.match(chart, /veto-charts-legal-links/);
});

test("isolated review serves the actual legal pages instead of chart on those paths", () => {
  const review = source("review/charts/main.tsx");
  assert.match(review, /function ReviewLanguageShell\(\)/);
  assert.match(review, /<I18nProvider urlLocale=\{urlLocale\} onLocaleChange=\{[\s\S]*?\}\}><Suspense[\s\S]*?<Outlet \/><\/Suspense><\/I18nProvider>/);
  assert.match(review, /const root = createRootRoute\(\{[\s\S]*?component:\s*ReviewLanguageShell/);
  assert.match(review, /component: VetoChartsExperience/);
  const registered = review.match(/routeTree:\s*root\.addChildren\(\[([^\]]+)\]\)/)?.[1]?.split(",").map(x => x.trim()) ?? [];
  for (const [id, path, kind] of [
    ["terms", "terms", "terms"], ["privacy", "privacy", "privacy"],
    ["risk", "risk-disclosure", "risk"], ["billingPolicy", "billing-policy", "billing"],
    ["refundPolicy", "refund-policy", "refund"], ["support", "support", "support"],
  ]) {
    const declaration = review.match(new RegExp('const ' + id + '\\s*=\\s*createRoute\\([\\s\\S]*?\\}\\);'))?.[0] ?? "";
    assert.ok(declaration.includes('path: "/' + path + '"'), path);
    assert.ok(declaration.includes('<VetoChartsLegalPage kind="' + kind + '"'), kind);
    assert.ok(registered.includes(id), id + " must be registered");
  }
  const shared = source("src/components/charts/veto-charts-legal.tsx");
  assert.match(review, /VetoChartsLegalPage/);
  assert.match(shared, /VetoOptionalAnalyticsControls/);
});

test("signup requires Terms acknowledgment without treating Privacy notice as analytics opt-in", () => {
  const auth = source("src/routes/auth.tsx");
  assert.match(auth, /const \[acceptedTerms, setAcceptedTerms\] = useState\(false\)/);
  assert.match(auth, /mode === "signup" && !acceptedTerms/);
  assert.match(auth, /type="checkbox" required checked=\{acceptedTerms\}/);
  assert.match(auth, /href="\/terms" target="_blank" rel="noopener noreferrer"/);
  assert.match(auth, /href="\/privacy" target="_blank" rel="noopener noreferrer"/);
  assert.match(auth, /This does not opt you in to optional analytics/);
});

test("analytics is opt-in and disabling deletes browser history and session ID", () => {
  const original = new Map();
  for (const key of ["window", "document", "navigator", "CustomEvent"]) {
    original.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
  }
  const local = new Map(), session = new Map();
  const storage = backing => ({
    getItem: key => backing.has(key) ? backing.get(key) : null,
    setItem: (key, value) => { backing.set(key, String(value)); },
    removeItem: key => { backing.delete(key); },
  });
  const dispatched = [];
  const setGlobal = (key, value) => Object.defineProperty(globalThis, key,
    {configurable: true, writable: true, value});
  try {
    setGlobal("window", {
      localStorage: storage(local),
      sessionStorage: storage(session),
      location: {pathname: "/veto-charts"},
      dispatchEvent: event => dispatched.push(event),
    });
    setGlobal("document", {referrer: "https://example.com/"});
    setGlobal("CustomEvent", class {
      constructor(name, init) { this.type = name; this.detail = init.detail; }
    });
    // Simulate legacy auto-captured events from the pre-consent version.
    local.set("veto:analytics-events:v1", '[{"legacy":true}]');
    session.set("veto:analytics-session:v1", "old-session-id");
    // No analytics endpoint is set in the Node unit runner.
    assert.equal(readOptionalAnalyticsConsent(), "unset");
    assert.equal(local.has("veto:analytics-events:v1"), false,
      "Upgrading without consent erases pre-consent event history");
    assert.equal(session.has("veto:analytics-session:v1"), false,
      "Upgrading without consent clears legacy session tracking");
    trackProductEvent("page_view");
    assert.equal(local.size, 0, "No consent must neither store data nor emit events");
    assert.equal(dispatched.length, 0);

    setOptionalAnalyticsConsent("yes");
    assert.equal(readOptionalAnalyticsConsent(), "yes");
    trackProductEvent("page_view", { source: "test" });
    assert.equal(readLocalProductEvents().length, 1);
    assert.equal(readLocalProductEvents()[0].path, "/veto-charts");
    assert.equal(dispatched.length, 1);

    setOptionalAnalyticsConsent("no");
    assert.equal(readOptionalAnalyticsConsent(), "no");
    assert.deepEqual(readLocalProductEvents(), []);
    assert.equal(session.size, 0, "Session analytics identifier must be deleted");
    trackProductEvent("page_view");
    assert.equal(dispatched.length, 1, "No new analytics events after withdrawal");

    clearOptionalAnalyticsHistory();
    assert.deepEqual(readLocalProductEvents(), []);
  } finally {
    for (const [key, descriptor] of original) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
});


test("isolated static preview and Vercel both serve policy deep links", () => {
  const vercel = JSON.parse(source("vercel.json"));
  const generator = source("scripts/prepare-charts-render-preview.mjs");
  for (const slug of ["veto-charts", "terms", "privacy", "risk-disclosure", "support"]) {
    assert.ok(vercel.rewrites.some(entry =>
      entry.source === "/" + slug && entry.destination === "/" + slug + "/index.html"),
      slug + " direct deep-link rewrite missing");
    assert.ok(vercel.rewrites.some(entry =>
      entry.source === "/" + slug + "/" && entry.destination === "/" + slug + "/index.html"),
      slug + " trailing-slash rewrite missing");
    assert.ok(generator.includes('"' + slug + '"'), slug + " physical static alias missing");
  }
  assert.match(generator, /copyFile\(index, new URL\("index\.html", dir\)\)/);
  assert.ok(vercel.headers.some(header =>
    header.headers.some(value =>
      value.key === "X-Robots-Tag" && value.value === "noindex, nofollow")),
    "Draft review must remain noindexed");
});

test("browser data export and deletion are exact-key scoped; never clear unrelated app storage", () => {
  const map = new Map([
    ["veto-charts-user-drawings-v10", '{"some":"raw future drawing"}'],
    ["veto-chart-market-favorites-v1", '["@107"]'],
    ["supabase.auth.token", "UNTOUCHED"],
    ["veto-locale", "ru"],
    ["veto:optional-analytics-consent:v1", "yes"],
  ]);
  const store = {
    getItem: key => map.has(key) ? map.get(key) : null,
    removeItem: key => { map.delete(key); },
  };
  const backup = collectChartBrowserData(store, "2026-11-06T00:00:00.000Z");
  assert.equal(backup.format, "veto-charts-local-export");
  assert.equal(backup.version, 1);
  assert.equal(backup.storage["veto-charts-user-drawings-v10"], '{"some":"raw future drawing"}');
  assert.deepEqual(Object.keys(backup.storage).sort(),
    ["veto-chart-market-favorites-v1", "veto-charts-user-drawings-v10"].sort());
  assert.ok(!Object.keys(backup.storage).some(key => key.includes("supabase")));
  const count = removeChartBrowserData(store);
  assert.equal(count, VETO_CHART_STORAGE_KEYS.length);
  assert.equal(map.has("veto-charts-user-drawings-v10"), false);
  assert.equal(map.has("veto-chart-market-favorites-v1"), false);
  assert.equal(map.get("supabase.auth.token"), "UNTOUCHED");
  assert.equal(map.get("veto-locale"), "ru");
  assert.equal(map.get("veto:optional-analytics-consent:v1"), "yes");
  const page = source("src/components/charts/veto-charts-legal.tsx");
  assert.match(page, /<VetoChartsBrowserDataControls ru=\{ru\}\/>/);
  assert.match(page, /if \(!confirmErase\)/);
  assert.doesNotMatch(source("src/domain/veto-charts-local-data.ts"), /localStorage\.clear\(/);
});
