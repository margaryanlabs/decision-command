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
  assert.ok(links.length >= 12, "expected all VETO stylesheets");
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
