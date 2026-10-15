import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const file = (name) => readFileSync(new URL("../" + name, import.meta.url), "utf8");
const css = file("src/components/command/command-first-fold-premium.css");
const ui = file("src/components/command/decision-experience.tsx");
const route = file("src/routes/_shell.app.tsx");

test("premium stylesheet is mounted after existing VETO command theme", () => {
  const first = route.indexOf('my-veto-command-v3.css');
  const premium = route.indexOf('command-first-fold-premium.css');
  assert.ok(first >= 0 && premium > first);
  assert.match(css, /\.my-veto-command-v3 \.decision-command-stage/);
  assert.match(css, /\.decision-command-stage__rail \{display:contents;\}/);
  assert.match(css, /\.decision-command-action-panel \{grid-column:1\/-1;\}/);
  assert.match(css, /grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
});

test("mobile and light are accessible, not shrunk desktop mockups", () => {
  assert.match(css, /@media \(max-width:1080px\)/);
  assert.match(css, /@media \(max-width:700px\)/);
  assert.match(css, /@media \(max-width:530px\)/);
  assert.match(css, /grid-auto-columns:minmax\(158px,64%\)/);
  assert.match(css, /scroll-snap-type:x proximity/);
  assert.match(css, /min-height:44px/);
  assert.match(css, /html\[data-veto-appearance="light"\]/);
  assert.match(css, /color-scheme:light/);
  assert.match(css, /prefers-reduced-motion:reduce/);
});

test("proof and hero display only real engine values, with no duplicate direction or fabricated metric", () => {
  const hero = ui.slice(ui.indexOf("export function DecisionHero("), ui.indexOf("const FACTORS"));
  assert.match(hero, /"MARKET ADMISSION"/);
  assert.doesNotMatch(hero, /snapshot\.state === "ENTER_LONG" \? "LONG" : "SHORT"/);
  assert.match(hero, /value=\{snapshot\.confidence\}/);
  assert.match(hero, /value=\{snapshot\.evidenceCoverage\}/);
  assert.match(hero, /value=\{snapshot\.dataIntegrity\}/);
  assert.match(hero, /role=\{value === null \? undefined : "meter"\}/);
  assert.match(hero, /aria-valuenow=\{value === null \? undefined/);
  assert.match(hero, /width: value === null \? "0%"/);
  const proof = ui.slice(ui.indexOf("export function DecisionProofPanel("), ui.indexOf("function LiveEvidenceRail("));
  assert.match(proof, /snapshot\.evidencePhase === "LIVE"/);
  assert.match(proof, /snapshot\.safetyScore/);
  assert.match(proof, /snapshot\.contextCoverage/);
  assert.match(proof, /hurdle === null/);
  assert.doesNotMatch(proof, /Math\.random\(/);
});

test("one next action still requires original navigation and trusted decision", () => {
  assert.match(ui, /const presentedState = decisionCurrent \? snapshot\.state : "UNAVAILABLE"/);
  assert.match(ui, /marketState=\{presentedState\}/);
  assert.match(ui, /nextStep\.kind === "terminal"/);
  assert.match(ui, /to="\/terminal\/\$symbol"/);
  assert.match(ui, /<span className="decision-command-action-panel__index">03<\/span>/);
});
