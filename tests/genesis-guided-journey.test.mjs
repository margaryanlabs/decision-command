import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { GENESIS_GUIDED_PATH, advanceGenesisJourney } from "../src/components/public/genesis-guided-path.ts";

const orb = readFileSync(new URL("../src/components/public/genesis-living-orb.tsx", import.meta.url), "utf8");
const css = readFileSync(new URL("../src/components/public/genesis-guided-path.css", import.meta.url), "utf8");
const hitTester = readFileSync(new URL("../src/components/public/genesis-orb-hit-testing.ts", import.meta.url), "utf8");

test("guided journey has three distinct, established editorial minds and chapter titles in both languages", () => {
  assert.equal(GENESIS_GUIDED_PATH.length, 3);
  assert.equal(new Set(GENESIS_GUIDED_PATH.map(step => step.id)).size,3);
  for(const mind of GENESIS_GUIDED_PATH){
    assert.ok(mind.topic.ru && mind.topic.en);
    assert.ok(mind.note.ru && mind.note.en);
  }
});

test("journey navigation is bounded and signals final completion", () => {
  assert.equal(advanceGenesisJourney(0,1),1);
  assert.equal(advanceGenesisJourney(1,1),2);
  assert.equal(advanceGenesisJourney(2,1),"complete");
  assert.equal(advanceGenesisJourney(0,-1),0);
  assert.equal(advanceGenesisJourney(2,-1),1);
  assert.equal(advanceGenesisJourney(99,1),0);
});

test("guided journey uses actual click controls, completes with personal idea invitation", () => {
  assert.match(orb,/const startJourney = \(\) =>/);
  assert.match(orb,/const resumeJourney = \(\) =>/);
  assert.match(orb,/advanceGenesisJourney\(journeyStep, direction\)/);
  assert.match(orb,/setJourneyComplete\(true\)/);
  assert.match(orb,/setActiveId\(GENESIS_GUIDED_PATH\[nextStep\]!\.id\)/);
  assert.match(orb,/href="#genesis-create" className="vg-pathway-start"/);
  assert.match(orb,/onClick=\{journeyActive \? resumeJourney : startJourney\}/);
  assert.match(orb,/GENESIS_GUIDED_PATH\.map/);
  assert.match(orb,/stopJourney\(\);setShowPersonal\(false\);setActiveId\(mind\.id\)/);
});

test("auto-spin freezes while a thought is being read, mobile archive is opt-in", () => {
  assert.match(orb,/!activeRef\.current && !showPersonalRef\.current/);
  assert.match(orb,/aria-expanded=\{archiveOpen\}/);
  assert.match(orb,/setArchiveOpen\(open=>!open\)/);
  assert.match(orb,/\{archiveOpen&&<div id="vg-orb-archive-minds"/);
  assert.match(css,/@media\(max-width:610px\)/);
  assert.match(css, /prefers-reduced-motion:reduce/);
  assert.match(hitTester, /Every visible decorative light/);
});

test("original star features and clear text attribution remain intact", () => {
  assert.match(orb,/setShowPersonal\(true\)/);
  assert.match(orb,/canvas\.addEventListener\("pointerdown",onDown\)/);
  assert.match(orb,/resolveOrbTap\(/);
  assert.match(orb,/not verbatim quotes or actual VETO members/);
});
