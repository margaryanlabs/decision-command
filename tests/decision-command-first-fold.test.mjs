import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isCurrentDecision } from "../src/domain/current-decision.ts";

const read = (name) => readFileSync(new URL("../" + name, import.meta.url), "utf8");
const now = Date.parse("2026-10-15T12:00:00Z");
const live = {
  isLive: true, hydrating: false, evidencePhase: "LIVE", updatedAt: now - 5_000,
};

test("only fresh, verified, hydrated-free evidence grants a current screen verdict", () => {
  assert.equal(isCurrentDecision(live, now), true);
  assert.equal(isCurrentDecision({ ...live, updatedAt: now - 60_000 }, now), true);
  assert.equal(isCurrentDecision({ ...live, updatedAt: now - 60_001 }, now), false);
  assert.equal(isCurrentDecision({ ...live, updatedAt: now + 5_000 }, now), true);
  assert.equal(isCurrentDecision({ ...live, updatedAt: now + 5_001 }, now), false);
  assert.equal(isCurrentDecision({ ...live, evidencePhase: "STALE" }, now), false);
  assert.equal(isCurrentDecision({ ...live, evidencePhase: "CONNECTING" }, now), false);
  assert.equal(isCurrentDecision({ ...live, isLive: false }, now), false);
  assert.equal(isCurrentDecision({ ...live, hydrating: true }, now), false);
  assert.equal(isCurrentDecision({ ...live, updatedAt: 0 }, now), false);
  assert.equal(isCurrentDecision({ ...live, updatedAt: Number.NaN }, now), false);
});

test("hero and overview consume the same current-decision predicate", () => {
  const ui = read("src/components/command/decision-experience.tsx");
  assert.match(ui, /const decisionCurrent = isCurrentDecision\(snapshot, now\)/);
  assert.match(ui, /const decisionCurrent = isCurrentDecision\(snapshot, radar\.now\)/);
  assert.match(ui, /evidencePhase: \(snapshot\.hydrating \? "CONNECTING"/);
  assert.match(ui, /snapshot\.evidencePhase === "LIVE" \? "STALE"/);
  assert.match(ui, /state: "UNAVAILABLE" as const/);
});

test("first-fold avoids duplicate verdict and offers distinct observed proof", () => {
  const ui = read("src/components/command/decision-experience.tsx");
  const hero = ui.slice(ui.indexOf("export function DecisionHero("), ui.indexOf("function EvidenceMetric("));
  const proof = ui.slice(ui.indexOf("export function DecisionProofPanel("), ui.indexOf("function LiveEvidenceRail("));
  assert.doesNotMatch(hero, /decision-next-watch/);
  assert.match(proof, /02 \/ EVIDENCE & CONDITIONS/);
  assert.doesNotMatch(proof, /WHY VETO DECIDED THIS/);
  assert.match(proof, /MARKET SAFETY/);
  assert.match(proof, /EXTERNAL CONTEXT/);
  assert.match(proof, /No current trade decision is available/);
  assert.ok(ui.indexOf('className="decision-market-context"') < ui.indexOf('className="decision-universe-console my-veto-alternate-assets"'));
  assert.match(ui, /decisionReason\(event\.summaryCode, ru\)/);
});

test("mobile has exactly five fixed tabs and legible evidence cards", () => {
  const shell = read("src/components/shell/app-shell.tsx");
  const css = read("src/components/command/my-veto-command-v3.css");
  assert.match(shell, /PRIMARY_NAV\.slice\(0, 5\)/);
  assert.match(shell, /<SidebarBody/);
  assert.match(css, /scroll-snap-type:x proximity/);
  assert.match(css, /grid-auto-columns:minmax\(155px,63%\)/);
  assert.match(css, /data-veto-appearance="light"/);
});
