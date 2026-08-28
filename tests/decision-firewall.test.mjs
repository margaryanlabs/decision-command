import assert from "node:assert/strict";
import test from "node:test";
import { evaluateDecisionFirewall } from "../src/domain/decision-firewall.ts";

const draft = {
  symbol: "BTC",
  side: "LONG",
  entry: 100,
  stop: 98,
  target: 104,
  sizeUsd: 10_000,
  leverage: 2,
  portfolioEquity: 100_000,
  strategy: "Breakout",
  thesis: "Observed liquidity recovery",
  invalidation: "Stop below structure",
};

const assessment = {
  decisionScore: 82,
  riskLevel: "LOW",
  riskReward: 2,
  riskUsd: 200,
  riskPct: 0.2,
  notionalPct: 10,
  factors: [],
  findings: [],
  recommendedSizeUsd: 10_000,
  recommendedLeverage: 2,
};

const preflight = {
  before: {},
  after: {},
  beforeScore: 20,
  afterScore: 24,
  riskDelta: 4,
  proposedVenue: "hyperliquid",
  backupVenue: "binance",
  routingScore: 88,
  existingAssetGrossUsd: 0,
  existingAssetNetUsd: 0,
  duplicateSameDirection: false,
  projectedVenueExposurePct: 32,
  warnings: [],
  veto: false,
};

const safety = {
  symbol: "BTC",
  event_ts: new Date().toISOString(),
  safety_score: 88,
  verdict: "CLEAN",
  integrity_risk: 8,
  liquidity_risk: 12,
  crowding_risk: 18,
  liquidation_risk: 10,
  volatility_risk: 15,
  flow_risk: 12,
  venue_risk: 8,
  reasons: ["Independent evidence is inside policy boundaries."],
  reevaluate_when: [],
  model_version: "safety-v0.2",
};

const admission = {
  symbol: "BTC",
  direction: "long",
  event_ts: new Date().toISOString(),
  action: "WAIT",
  candidate_action: "ENTER_LONG",
  score: 78,
  confidence: 0.74,
  net_edge_bps: 7.2,
  required_edge_bps: 6.4,
  evidence_coverage: 100,
  hard_vetoes: [],
  review_reasons: ["PRIVATE_PORTFOLIO_CONTEXT_REQUIRED"],
  factors: { microstructure: 31, crowding: 8, liquidity_penalty: 4 },
  reevaluate_when: [],
  external_context: { coverage: 100, source_count: 4, missing: [], stale: [] },
  model_version: "admission-v0.2",
  expires_at: new Date(Date.now() + 15_000).toISOString(),
};

const base = () => ({
  draft: structuredClone(draft),
  assessment: structuredClone(assessment),
  preflight: structuredClone(preflight),
  violations: [],
  safety: structuredClone(safety),
  safetyTrusted: true,
  admission: structuredClone(admission),
  admissionTrusted: true,
  marketObserved: true,
  accountObserved: true,
  reviewedVerdict: undefined,
});

test("ALLOW requires all observed evidence and portfolio controls", () => {
  const result = evaluateDecisionFirewall(base());
  assert.equal(result.state, "ALLOW");
  assert.equal(result.canPaperExecute, true);
});

test("missing observed market context fails closed to WAIT", () => {
  const input = base();
  input.marketObserved = false;
  const result = evaluateDecisionFirewall(input);
  assert.equal(result.state, "WAIT");
  assert.equal(result.canPaperExecute, false);
});

test("hard governors outrank otherwise missing evidence", () => {
  const input = base();
  input.admission.hard_vetoes = ["EVENT_RISK_WINDOW"];
  input.admission.candidate_action = "VETO";
  input.accountObserved = false;
  const result = evaluateDecisionFirewall(input);
  assert.equal(result.state, "VETO");
  assert.match(result.strongestCounterargument, /Event Risk Window/i);
});

test("correctable sizing risk produces MODIFY, not ALLOW", () => {
  const input = base();
  input.assessment.recommendedSizeUsd = 4_000;
  input.assessment.riskPct = 2.2;
  input.assessment.riskUsd = 2_200;
  const result = evaluateDecisionFirewall(input);
  assert.equal(result.state, "MODIFY");
  assert.equal(result.recommendedSizeUsd, 4_000);
  assert.equal(result.canPaperExecute, false);
});

test("missing equity never emits fabricated percentage or safe notional", () => {
  const input = base();
  input.accountObserved = false;
  input.draft.portfolioEquity = 1;
  input.assessment.riskPct = 25_000;
  input.assessment.recommendedSizeUsd = 0;
  input.violations = [
    {
      key: "maxPositionRisk",
      mode: "BLOCK",
      title: "Position risk too high",
      detail: "25000.00% equity at stop vs 1.25% rule.",
    },
  ];
  const result = evaluateDecisionFirewall(input);
  assert.equal(result.state, "WAIT");
  assert.equal(result.canPaperExecute, false);
  assert.equal(result.recommendedSizeUsd, 0);
  assert.match(result.alternatives[0].metric, /equity unavailable/i);
  assert.match(result.alternatives[1].metric, /safe notional locked/i);
  assert.doesNotMatch(result.alternatives[0].metric, /25000/);
});
