import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (name) => readFileSync(new URL("../" + name, import.meta.url), "utf8");
const ui = read("src/components/command/decision-experience.tsx");
const route = read("src/routes/_shell.app.tsx");
const css = read("src/components/command/command-review-lenses.css");

test("secondary source and risk desks mount only when actively opened", () => {
  assert.match(ui, /const \[openDetail, setOpenDetail\] = useState<"evidence" \| "personal" \| null>\(null\)/);
  assert.match(ui, /openDetail === "evidence" \? <LiveEvidenceRail symbol=\{snapshot\.symbol\} \/>/);
  assert.match(ui, /openDetail === "personal" \? \(/);
  assert.match(ui, /<DecisionPersonalContext\s+key=\{snapshot\.symbol\}/);
  assert.match(ui, /const \[atlasOpen, setAtlasOpen\] = useState\(false\)/);
  assert.match(ui, /atlasOpen \? <EvidenceAtlas snapshots=\{radar\.snapshots\}/);
  assert.match(ui, /const \[vaultOpen, setVaultOpen\] = useState\(false\)/);
  assert.match(ui, /vaultOpen \? \(\s*<div className="deep-evidence-stack">/);
});

test("source and risk drilldowns remain reachable by deep links and accessible buttons", () => {
  assert.match(ui, /window\.location\.hash === "#veto-command-evidence"/);
  assert.match(ui, /window\.location\.hash === "#veto-command-personal"/);
  assert.match(ui, /window\.addEventListener\("hashchange", openHashTarget\)/);
  assert.match(ui, /window\.removeEventListener\("hashchange", openHashTarget\)/);
  assert.match(ui, /href="#veto-command-evidence"[^>]*onClick=\{\(\) => setOpenDetail\("evidence"\)\}/);
  assert.match(ui, /href="#veto-command-personal"[^>]*onClick=\{\(\) => setOpenDetail\("personal"\)\}/);
  assert.match(ui, /aria-expanded=\{openDetail === "evidence"\} aria-controls="veto-command-evidence-panel"/);
  assert.match(ui, /aria-expanded=\{openDetail === "personal"\} aria-controls="veto-command-personal-panel"/);
  assert.match(ui, /<div id="veto-command-evidence-panel" hidden=\{openDetail !== "evidence"\}>/);
  assert.match(ui, /<div id="veto-command-personal-panel" hidden=\{openDetail !== "personal"\}>/);
});

test("primary decision, genuine market trace, and evidence passport remain present", () => {
  assert.match(ui, /<DecisionHero snapshot=\{presented\} \/>/);
  assert.match(ui, /<DecisionProofPanel snapshot=\{presented\} visualBars \/>/);
  assert.match(ui, /<DecisionEvidencePassport snapshot=\{snapshot\} current=\{decisionCurrent\} onInspectSources=\{\(\) => setOpenDetail\("evidence"\)\} \/>/);
  assert.match(ui, /<CommandMarketTrace symbol=\{snapshot\.symbol\} \/>/);
  assert.match(ui, /marketState=\{presentedState\}/);
  assert.match(ui, /const decisionCurrent = isCurrentDecision\(snapshot, radar\.now\)/);
});

test("Command review styling is scoped, responsive and not deceptive", () => {
  assert.match(route, /import "@\/components\/command\/command-review-lenses\.css"/);
  assert.match(css, /\.my-veto-command-v3 \.veto-command-review-lens/);
  assert.match(css, /\[hidden\] \{display:none !important;\}/);
  assert.match(css, /@media \(max-width:490px\)/);
  assert.match(css, /scroll-snap-type:x proximity/);
  assert.match(css, /html\[data-veto-appearance="light"\]/);
  assert.match(css, /@media \(prefers-reduced-motion:reduce\)/);
  assert.match(css, /:focus-visible/);
  assert.doesNotMatch(css, /animation-iteration-count:infinite|background:.*#00ff00/);
});
