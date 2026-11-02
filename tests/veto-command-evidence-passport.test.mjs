import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isCurrentDecision } from "../src/domain/current-decision.ts";
import {
  formatDecisionObservedUtc,
  projectDecisionPassport,
} from "../src/domain/decision-evidence-passport.ts";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const now = Date.parse("2026-11-01T12:00:00Z");
const observation = {
  updatedAt: now - 1_000,
  modelVersion: "veto-core-verified",
  decision: {source:"MARKET_SAFETY",evidenceId:"BTC:MARKET_STATE:observed"},
};

test("UTC evidence identity prints only actual finite observation times", () => {
  assert.equal(formatDecisionObservedUtc(Date.parse("2026-11-01T10:00:00Z")), "2026-11-01 10:00:00 UTC");
  for (const invalid of [0, -1, NaN, Infinity, -Infinity, 9e15]) {
    assert.equal(formatDecisionObservedUtc(invalid), null);
  }
});

test("no evidence id or model version independently creates a CURRENT decision", () => {
  const stale = projectDecisionPassport(observation, false);
  assert.equal(stale.status, "HISTORICAL");
  assert.equal(stale.evidenceId, "BTC:MARKET_STATE:observed");
  assert.equal(stale.source, "MARKET_SAFETY");
  const unavailable = projectDecisionPassport({
    updatedAt: 0, modelVersion: "", decision: {source:"NONE",evidenceId:null},
  }, false);
  assert.deepEqual(unavailable, {
    status: "UNAVAILABLE", source: null, observedUtc: null,
    evidenceId: null, modelVersion: null,
  });
});

test("only the existing fail-closed decision predicate may authorize CURRENT presentation", () => {
  const live = { isLive:true, hydrating:false, evidencePhase:"LIVE", updatedAt:now-1_000 };
  assert.equal(projectDecisionPassport(observation,isCurrentDecision(live,now)).status,"CURRENT");
  assert.equal(projectDecisionPassport({...observation,updatedAt:0},true).status,"UNAVAILABLE",
    "even a caller claiming CURRENT cannot fabricate an observation timestamp");
  assert.equal(projectDecisionPassport(observation,isCurrentDecision({...live,evidencePhase:"STALE"},now)).status,"HISTORICAL");
  assert.equal(projectDecisionPassport(observation,isCurrentDecision({...live,hydrating:true},now)).status,"HISTORICAL");
  assert.equal(projectDecisionPassport(observation,isCurrentDecision({...live,updatedAt:now-61_000},now)).status,"HISTORICAL");
});

test("one command verdict and a non-invasive, inspectable source passport", () => {
  const shell = read("src/components/shell/app-shell.tsx");
  const strip = read("src/components/command/global-decision-strip.tsx");
  const route = read("src/routes/_shell.app.tsx");
  const experience = read("src/components/command/decision-experience.tsx");
  const passport = read("src/components/command/decision-evidence-passport.tsx");
  const css = read("src/components/command/decision-evidence-passport.css");
  assert.match(strip, /isCurrentDecision\(snapshot, now\)/);
  assert.match(shell, /pathname !== "\/app"/);
  assert.match(experience, /<DecisionEvidencePassport snapshot=\{snapshot\} current=\{decisionCurrent\} onInspectSources=\{\(\) => setOpenDetail\("evidence"\)\} \/>/);
  assert.match(passport, /projectDecisionPassport\(snapshot, current\)/);
  assert.match(passport, /onClick=\{onInspectSources\}/);
  assert.match(passport, /const passportCurrent = passport\.status === "CURRENT"/);
  assert.match(passport, /data-current=\{passportCurrent \? "true" : "false"\}/);
  assert.doesNotMatch(passport, /\{current\s*\?/);
  assert.doesNotMatch(passport, /useRuntimeHealth\(|useVetoLive\(|usePublicEvidence\(/);
  assert.match(route, /DecisionWorkspace/);
  assert.match(css, /max-width:480px/);
  assert.match(css, /data-veto-appearance="light"/);
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.match(passport, /Last record · not live/);
  assert.match(passport, /No trading admission is shown without current evidence/);
});

test("secondary Command Cockpit never promotes an old decision or its risk scores", () => {
  const cockpit = read("src/components/command/command-cockpit.tsx");
  assert.match(cockpit, /isCurrentDecision\(snapshot, now\)/);
  assert.match(cockpit, /const presentedState = decisionCurrent \? snapshot\.state : "UNAVAILABLE"/);
  assert.match(cockpit, /data-live=\{decisionCurrent \? "true" : "false"\}/);
  assert.match(cockpit, /data-state=\{presentedState\}/);
  assert.match(cockpit, /decisionCurrent \? score\(snapshot\.confidence\) : "—"/);
  assert.match(cockpit, /decisionCurrent \? \(snapshot\.safetyVerdict/);
  assert.match(cockpit, /текущее решение \$\{presentedState\}/);
  assert.doesNotMatch(cockpit, /current decision \$\{snapshot\.state\}/);
});

test("Evidence Passport copy control is optional, read-only and honest about failures", () => {
  const passport = read("src/components/command/decision-evidence-passport.tsx");
  const styles = read("src/components/command/decision-evidence-passport.css");
  assert.match(passport, /\{id \? \(/, "no copy action when evidence ID is absent");
  assert.match(passport, /navigator\.clipboard\?\.writeText/);
  assert.match(passport, /await navigator\.clipboard\.writeText\(id\)/);
  assert.match(passport, /setCopyStatus\("failed"\)/);
  assert.match(passport, /aria-label=\{ru \? "Копировать идентификатор доказательства"/);
  assert.match(passport, /role="status" aria-live="polite"/);
  assert.match(styles, /veto-evidence-passport__copy:focus-visible/);
  assert.match(styles, /max-width:480px/);
  assert.match(styles, /grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  assert.match(styles, /max-width:340px/);
});

test("mobile Command shortcuts and evidence navigation remain reachable without extra data calls", () => {
  const page = read("src/routes/_shell.app.tsx");
  const css = read("src/components/command/command-workspace-mobile.css");
  const workspace = read("src/components/command/decision-experience.tsx");
  assert.ok(page.indexOf("my-veto-command-v3.css") < page.indexOf("command-workspace-mobile.css"));
  assert.match(page, /className="veto-terminal-quicklinks grid/);
  for (const destination of ["/markets","/portfolio","/research-terminal"]) {
    assert.ok(page.includes('to="' + destination + '"'), destination + " remains reachable");
  }
  assert.match(css, /grid-auto-flow:column/);
  assert.match(css, /scroll-snap-type:x proximity/);
  assert.match(css, /overscroll-behavior-inline:contain/);
  assert.match(css, /veto-command-waypoints__link/);
  assert.match(css, /scroll-margin-top/);
  assert.match(workspace, /className="decision-proof__checks" role="region" tabIndex=\{0\}/);
  assert.match(workspace, /Evidence metrics · scrollable/);
  assert.match(css, /prefers-reduced-motion:reduce/);
  assert.match(css, /data-veto-appearance="light"/);
  for (const anchor of ["veto-command-market","veto-command-evidence","veto-command-personal"]) {
    assert.ok(workspace.includes('href="#' + anchor + '"'), anchor + " is linked");
    assert.ok(workspace.includes('id="' + anchor + '"'), anchor + " target exists");
  }
});
