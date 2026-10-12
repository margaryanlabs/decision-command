import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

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
  assert.ok(!stylesheet.includes('[class*="bg-[#0"]'), "Unsafe blanket chart background selector");
  assert.ok(stylesheet.includes(".tv-lightweight-charts"));
  assert.ok(stylesheet.includes("background: var(--primary) !important"));
});
