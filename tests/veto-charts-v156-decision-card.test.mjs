import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildDecisionCardModel } from "../src/domain/veto-charts-v156-decision-card.ts";

const read=(path)=>readFileSync(new URL(path,import.meta.url),"utf8");
const base={
  symbol:"BTC",interval:"15m",asOf:1_700_000_000_000,replaying:true,
  result:{status:"ERROR"},visibleWindow:null,
};
test("V156 refuses current decision in historical replay, regardless of price",()=>{
  const value=buildDecisionCardModel(base);
  assert.equal(value.verdict,"UNAVAILABLE");
  assert.equal(value.reason,"REPLAY");
  assert.equal(value.tradeAuthorized,false);
  assert.equal(value.primary,null);
  assert.equal(value.price,null);
  assert.equal(value.checks[0].status,"pending");
});
test("V156 with missing source fails closed, never suggests a position",()=>{
  const value=buildDecisionCardModel({...base,replaying:false});
  assert.equal(value.verdict,"UNAVAILABLE");
  assert.equal(value.reason,"SOURCE_NOT_READY");
  assert.equal(value.alternative,null);
  assert.equal(value.observedAt,null);
  assert.ok(value.checks.every(item=>item.status!=="pass"));
});
test("V156 card inherits verified V125 scenarios and stays non-executable",()=>{
  const domain=read("../src/domain/veto-charts-v156-decision-card.ts");
  const terminal=read("../src/components/charts/veto-charts-experience.tsx");
  const card=read("../src/components/charts/veto-charts-v156-decision-card.tsx");
  assert.match(domain,/buildV125DecisionSurface\(context\)/);
  assert.match(domain,/tradeAuthorized: false/);
  assert.match(domain,/CONDITIONAL/);
  assert.match(domain,/status: "pending"/);
  assert.match(terminal,/<VetoChartsV156DecisionCard context=\{context\} ru=\{ru\}/);
  assert.match(terminal,/view.mode!=="clean" && !researchOnlySelected && !focus/);
  assert.match(card,/className="v156-verdict"/);
  assert.match(card,/className="v156-details"/);
  assert.match(card,/<details/);
  assert.doesNotMatch(card,/fakePnl|fakeProfits|confidenceScore/);
  assert.match(card,/data-v156-decision-card/);
  assert.match(card,/Not an order, advice, or profit forecast/);
  assert.doesNotMatch(card,/\.rpc\(|submitOrder|placeOrder|exchangeOrder|service_role|guaranteed profit/i);
});
test("V156 animated landing labels the demo and respects reduced motion",()=>{
  const landing=read("../src/components/charts/veto-charts-v86-landing.tsx");
  const showcase=read("../src/components/charts/veto-charts-v156-landing-showcase.tsx");
  const css=read("../src/components/charts/veto-charts-v156-landing-showcase.css");
  assert.match(landing,/<VetoChartsV156LandingShowcase ru=\{ru\}/);
  assert.match(showcase,/DEMO · NOT A MARKET SIGNAL/);
  assert.match(showcase,/prefers-reduced-motion/);
  assert.match(showcase,/aria-pressed/);
  assert.match(css,/@media\\(max-width:530px\\)/);
  assert.match(css,/#050506/);
  assert.doesNotMatch(css,/#(?:[12][0-9a-f]1[0-9a-f]2[0-9a-f]|[3-9][0-9a-f]2[0-9a-f]3[0-9a-f])/i);
});

test("V157 compact graphite card keeps checks folded and avoids purple glass",()=>{
  const card=read("../src/components/charts/veto-charts-v156-decision-card.tsx");
  const css=read("../src/components/charts/veto-charts-v156-decision-card.css");
  assert.match(card,/<details className="v156-details">/);
  assert.match(card,/disabled=\{!card.primary\}/);
  assert.match(css,/--d-bg:#090a0b/);
  assert.match(css,/@media\(max-width:700px\)/);
  assert.doesNotMatch(css,/radial-gradient|blur\(|backdrop-filter|#[0-9a-f]{2}(?:1[0-9a-f])(?:2[0-9a-f])/i);
});
