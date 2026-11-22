import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("all 16 offered languages are recognized by provider and selection UI", () => {
  const source = read("src/lib/i18n.tsx");
  for (const code of ["en","ru","es","de","fr","pt","tr","ar","zh","ja","ko","uk","hi","id","it","vi"]) {
    assert.match(source, new RegExp(`code: "${code}"`));
  }
  const control = read("src/components/charts/veto-language-switcher.tsx");
  assert.match(control, /LOCALE_OPTIONS\.map/);
  assert.match(control, /aria-label=\{t\("language"\)\}/);
});

test("URL languages survive route changes, and translated SEO is not falsely advertised", () => {
  const seo = read("src/lib/veto-charts-public-seo.ts");
  const root = read("src/routes/__root.tsx");
  assert.match(seo, /isLocale\(locale\)/);
  assert.match(seo, /locale === "hy" \? publicLocale\(url\.pathname, locale\) : locale/);
  assert.match(seo, /noindex, follow/);
  assert.match(root, /retainSearchParams<\{ lang\?: ChartsUrlLocale \}>/);
  assert.match(root, /if \(locale !== "en"\) search\.set\("lang", locale\)/);
  assert.match(root, /urlLocale === "ar" \? "rtl" : "ltr"/);
});

test("the product header, standalone landing, and account use the shared language selector", () => {
  for (const path of [
    "src/components/charts/veto-charts-global-nav.tsx",
    "src/components/charts/veto-charts-v86-landing.tsx",
    "src/components/charts/veto-charts-account.tsx",
  ]) assert.match(read(path), /<VetoLanguageSwitcher/);
});

test("landing hero and calls to action have explicit copy for every offered language", () => {
  const landing = read("src/components/charts/veto-charts-v86-landing.tsx");
  for (const code of ["en","ru","es","de","fr","pt","tr","ar","zh","ja","ko","uk","hi","id","it","vi"]) {
    assert.match(landing, new RegExp(`^  ${code}: \\{`, "m"));
  }
  assert.match(landing, /const t = translations\[locale\]/);
});

test("account offers EN as well as RU for primary profile, backup, and access text", () => {
  const account = read("src/components/charts/veto-charts-account.tsx");
  assert.match(account, /Your research terminal/);
  assert.match(account, /Chart sync/);
  assert.match(account, /Sign in with email to view your membership/);
  assert.match(account, /ADD MARKET/);
});
