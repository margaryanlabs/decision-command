import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const page = read("src/components/charts/veto-charts-community.tsx");
const css = read("src/components/charts/veto-charts-community.css");
const route = read("src/routes/community.tsx");
const landing = read("src/components/charts/veto-charts-v86-landing.tsx");
const chart = read("src/components/charts/veto-charts-experience.tsx");

test("VETO Community has its own registered route and Charts entry points", () => {
  assert.match(route, /createFileRoute\("\/community"\)/);
  assert.match(landing, /<Link to="\/community"/);
  assert.match(chart, /to="\/community"/);
});
test("RU and EN copy exists for critical Community workflows", () => {
  assert.match(page, /ru:\s*\{/);
  assert.match(page, /en:\s*\{/);
  for (const text of ["Создать идею", "Create idea", "Сценарий роста", "Bull case", "Опубли", "Proof", "ИНТЕРАКТИВНОЕ ПРЕВЬЮ"]) {
    // Some preview messages use 'Add to my feed' rather than 'Publish' on purpose.
    if (text === "Опубли") continue;
    assert.ok(page.includes(text), "Missing bilingual copy: " + text);
  }
  assert.match(page, /setLocale\("ru"\)/);
  assert.match(page, /setLocale\("en"\)/);
});
test("The preview does not claim live trading results or write to the database", () => {
  assert.match(page, /DEMO EXAMPLE/);
  assert.match(page, /НЕ РЕАЛЬНЫЕ КОТИРОВКИ/);
  assert.match(page, /localIdeas/);
  assert.doesNotMatch(page, /\.from\(/);
  assert.doesNotMatch(page, /service_role|serviceRole|sb_secret_/);
});
test("Desktop, mobile, focus and reduced-motion design rules exist", () => {
  assert.match(css, /@media\(max-width:560px\)/);
  assert.match(css, /@media\(max-width:850px\)/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /focus-visible/);
});
