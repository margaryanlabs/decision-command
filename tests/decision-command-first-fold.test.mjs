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

test("mobile has four core tabs, functional More drawer and legible evidence cards", () => {
  const shell = read("src/components/shell/app-shell.tsx");
  const css = read("src/components/command/my-veto-command-v3.css");
  assert.match(shell, /PRIMARY_NAV\.slice\(0, 4\)/);
  assert.match(shell, /veto-mobile-more/);
  assert.match(shell, /onClick=\{\(\) => setMobileNav\(true\)\}/);
  assert.match(shell, /<SidebarBody/);
  assert.match(css, /scroll-snap-type:x proximity/);
  assert.match(css, /grid-auto-columns:minmax\(155px,63%\)/);
  assert.match(css, /data-veto-appearance="light"/);
});

test("public VETO homepage preserves the three method cards and moves them ahead of engineering health", () => {
  const page = read("src/routes/index.tsx");
  const methodStart = page.indexOf('<section id="veto-method"');
  const assetScope = page.indexOf("<UnifiedAssetScope compact />");
  const sourceStatus = page.indexOf("<MarketSourceStatus compact />");
  const intelligenceWire = page.indexOf("<VetoIntelligenceWire compact />");
  const methodEnd = page.indexOf("</section>", methodStart);
  assert.ok(methodStart > 0 && methodStart < assetScope, "method must follow the hero");
  assert.ok(assetScope < sourceStatus && sourceStatus < intelligenceWire, "technical source status follows the method");
  assert.equal((page.slice(methodStart, methodEnd).match(/className="veto-home-method__card"/g) ?? []).length, 3);
  assert.match(page, /<PublicMarketPulse \/>/, "the real market evidence stage is retained");
  assert.match(page, /<VetoFirstVisit replaySignal=/, "the first-visit tour is retained");
});

test("public VETO homepage uses clear progressive disclosure without hiding research access", () => {
  const page = read("src/routes/index.tsx");
  const css = read("src/components/public/veto-home-first-fold.css");
  assert.match(page, /<nav className="veto-home-hero__subroutes"/);
  assert.match(page, /href="#veto-method"/);
  assert.match(page, /<details className="veto-home-hero__more">/);
  for (const path of ["/live", "/app", "/markets", "/proof", "/research-terminal", "/pricing", "/experience-lab"]) {
    assert.ok(page.includes('to="' + path + '"'), path + " must remain reachable");
  }
  assert.ok(page.indexOf('import "@/components/public/veto-home-hero.css"') < page.indexOf('import "@/components/public/veto-home-first-fold.css"'));
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.match(css, /focus-visible/);
  assert.match(css, /data-veto-appearance="light"/);
  assert.match(css, /max-width: 610px/);
  assert.doesNotMatch(css, /veto-home-method__card\s*\{/);
});

test("home evidence desk keeps data and trading authority separate", () => {
  const page = read("src/routes/index.tsx");
  const desk = page.indexOf('id="veto-market-context"');
  const scope = page.indexOf("<UnifiedAssetScope compact />");
  const source = page.indexOf("<MarketSourceStatus compact />");
  const wire = page.indexOf("<VetoIntelligenceWire compact />");
  assert.ok(desk > page.indexOf('<section id="veto-method"'));
  assert.ok(desk < scope && scope < source && source < wire);
  assert.match(page, /Market quotes, source health and trading admission are separate checks/);
  assert.match(page, /Нет данных — нет выдуманного сигнала/);
  assert.match(page, /const \[evidenceDeskOpen, setEvidenceDeskOpen\] = useState\(false\)/);
  assert.match(page, /onToggle=\{\(event\) => setEvidenceDeskOpen\(event.currentTarget.open\)\}/);
  assert.match(page, /\{evidenceDeskOpen \? \(\s*<div className="veto-home-source-desk__details">/);
  assert.equal((page.match(/<MarketSourceStatus compact \/>/g) ?? []).length, 1);
  assert.equal((page.match(/<VetoIntelligenceWire compact \/>/g) ?? []).length, 1);
  assert.match(page, /to="\/markets" className="veto-home-source-desk__action"/);
});

test("home shows measurable evidence and proof before advanced research", () => {
  const page = read("src/routes/index.tsx");
  const evidence = page.indexOf("<PublicDataEvidence />");
  const proof = page.indexOf("<PublicProofTeaser />");
  const research = page.indexOf("<ResearchFlowBeacon />");
  assert.ok(evidence > 0 && evidence < proof && proof < research);
  assert.equal((page.match(/<PublicProofTeaser \/>/g) ?? []).length, 1);
  assert.equal((page.match(/className="veto-home-method__card"/g) ?? []).length, 3);
});

test("homepage polish is isolated from risk engine and supports both appearance modes", () => {
  const page = read("src/routes/index.tsx");
  const css = read("src/components/public/veto-home-evidence.css");
  assert.match(page, /import "@\/components\/public\/veto-home-evidence.css"/);
  assert.match(page, /className="veto-home-firewall__card/);
  assert.match(css, /\.veto-public-home \.veto-home-source-desk/);
  assert.match(css, /veto-home-firewall__card/);
  assert.match(css, /data-veto-appearance="light"/);
  assert.match(css, /max-width: 640px/);
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.match(css, /focus-visible/);
  assert.doesNotMatch(css, /veto-home-method__card\s*\{/);
});

test("public VETO home puts capital governance, agent, science and account in a coherent journey", () => {
  const page = read("src/routes/index.tsx");
  const positions = [
    "<PublicProofTeaser />",
    'className="veto-home-firewall',
    'className="veto-home-decision-journey',
    'className="veto-home-agent grid',
    'className="veto-home-principle grid',
    'id="veto-research-chapter"',
    'className="veto-home-personal rounded',
  ].map((token) => page.indexOf(token));
  assert.ok(positions.every((value) => value >= 0), "each chapter must be present");
  assert.ok(positions.every((value, index) => index === 0 || value > positions[index - 1]), "chapters should follow the intended decision narrative");
  assert.equal((page.match(/<ResearchFlowBeacon \/>/g) ?? []).length, 1);
  assert.equal((page.match(/<PublicResearchExperience \/>/g) ?? []).length, 1);
  assert.equal((page.match(/<PublicProofTeaser \/>/g) ?? []).length, 1);
  assert.equal((page.match(/className="veto-home-method__card"/g) ?? []).length, 3);
});

test("decision-journey tiles really navigate to six existing workspaces", () => {
  const page = read("src/routes/index.tsx");
  const start = page.indexOf('className="veto-home-journey-grid');
  const end = page.indexOf('</section>', start);
  const journey = page.slice(start, end);
  for (const path of ["/eye", "/models", "/portfolio", "/bots", "/casebook", "/analytics"]) {
    assert.match(journey, new RegExp('to="' + path + '"'));
  }
  assert.match(page, /to\?: "\/eye" \| "\/gods-eye" \| "\/models"/);
  assert.match(page, /veto-home-principle-card--link/);
});

test("Agent public schematic never claims execution authority and My VETO avoids sync promises", () => {
  const page = read("src/routes/index.tsx");
  assert.match(page, /ILLUSTRATIVE RISK GATES · NOT A LIVE STATUS/);
  assert.match(page, /СХЕМА РИСК-КОНТРОЛЯ · НЕ ТЕКУЩИЙ СТАТУС/);
  assert.match(page, /Connecting a read-only exchange account is optional/);
  assert.match(page, /No custody/);
  assert.doesNotMatch(page, /governance limits across devices/);
});

test("final public-home visual stylesheet stays route-scoped and mobile accessible", () => {
  const page = read("src/routes/index.tsx");
  const css = read("src/components/public/veto-home-editorial.css");
  assert.match(page, /import "@\/components\/public\/veto-home-editorial.css"/);
  assert.match(css, /\.veto-public-home \.veto-home-agent/);
  assert.match(css, /\.veto-public-home \.veto-home-research-chapter/);
  assert.match(css, /\.veto-public-home \.veto-home-personal/);
  assert.match(css, /data-veto-appearance="light"/);
  assert.match(css, /@media \(max-width: 640px\)/);
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.match(css, /focus-visible/);
  assert.doesNotMatch(css, /veto-home-method__card\s*\{/);
});
