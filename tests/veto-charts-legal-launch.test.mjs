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

const source = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("VETO Charts has separate accessible Terms, Privacy, Risk and Support pages", () => {
  const doc = source("src/components/charts/veto-charts-legal.tsx");
  const links = source("src/components/charts/veto-charts-legal-links.tsx");
  const css = source("src/components/charts/veto-charts-legal.css");
  for (const [path, kind] of [
    ["terms", "terms"],
    ["privacy", "privacy"],
    ["risk-disclosure", "risk"],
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
  assert.match(doc, /Pre-launch edition — legal review required/);
  assert.match(doc, /margaryanlabs@gmail.com/);
  assert.match(css, /@media\(max-width:720px\)/);
  assert.match(css, /focus-visible/);
  const chart = source("src/components/charts/veto-charts-experience.tsx");
  assert.match(chart, /<VetoLegalLinks ru=\{ru\} compact \/>/);
  assert.match(chart, /veto-charts-legal-links/);
});

test("isolated review serves the actual legal pages instead of chart on those paths", () => {
  const review = source("review/charts/main.tsx");
  assert.match(review, /<I18nProvider><Outlet \/><\/I18nProvider>/);
  assert.match(review, /component: VetoChartsExperience/);
  for (const path of ["/terms", "/privacy", "/risk-disclosure", "/support"]) {
    assert.ok(review.includes('path: "' + path + '"'), path);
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
    // No analytics endpoint is set in the Node unit runner.
    assert.equal(readOptionalAnalyticsConsent(), "unset");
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
