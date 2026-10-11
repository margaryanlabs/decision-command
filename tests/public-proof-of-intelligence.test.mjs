import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  parsePublicQualityProof, parsePublicEdgeProof, parsePublicDecisionTrace,
  baselineChartSegments,
} from "../src/domain/public-proof-of-intelligence.ts";
const now = Date.parse("2026-10-10T12:00:00Z");
const withTime = "2026-10-02T03:01:08Z";
const base = {
  scope_key:"GLOBAL",computed_at:withTime,model_version:"admission-v0.3-empirical-edge",
  sample_status:"INSUFFICIENT",n_closed_loop:26613,overall_score:98.9,
  methodology_version:"decision-quality-v3",weaknesses:["net_edge","regime"],
  baseline_comparison:{
    scope:"latest_10000_canonical_market_outcomes",
    semantics:"Overlapping decision observations; descriptive baseline evidence, not executable portfolio PnL.",
    by_horizon:{
      "ALL":{n:10000,always_long_net_bps:15.66,always_wait_net_bps:0,always_short_net_bps:-17.11,veto_selected_net_bps:0},
      "5m":{n:1143,always_long_net_bps:1.02,always_wait_net_bps:0,always_short_net_bps:-2.46,veto_selected_net_bps:0},
      "5s":{n:5,always_long_net_bps:1.9,always_wait_net_bps:0,always_short_net_bps:0,veto_selected_net_bps:0},
    },
  },
};
test("published baseline report remains archival and insufficient, no fake score",()=>{
  const report=parsePublicQualityProof(base,now);
  assert.equal(report.status,"ARCHIVE");
  assert.equal(report.asOf,withTime.replace("Z",".000Z"));
  assert.equal(report.closedLoopCount,26613);
  assert.equal(report.verifiedScore,null);
  assert.equal(report.sampleStatus,"INSUFFICIENT");
  assert.deepEqual(report.horizons.map(h=>h.horizon),["5m","ALL"]);
  const all=report.horizons.find(h=>h.horizon==="ALL");
  assert.equal(all.rows.find(r=>r.id==="long").value,15.66);
  assert.equal(all.rows.find(r=>r.id==="veto").value,0);
  const segments=baselineChartSegments(all.rows);
  assert.equal(segments.find(r=>r.id==="short").left,1);
  assert.equal(segments.find(r=>r.id==="long").left,50);
});
test("altered scope, methodology, NaN and tiny cohorts are excluded",()=>{
  assert.equal(parsePublicQualityProof({...base,scope_key:"OTHER"},now).status,"UNAVAILABLE");
  assert.equal(parsePublicQualityProof({...base,baseline_comparison:{...base.baseline_comparison,semantics:"independent audited portfolio PnL"}},now).horizons.length,0);
  const bad={...base,baseline_comparison:{...base.baseline_comparison,by_horizon:{
    "ALL":{n:2,always_long_net_bps:2,always_short_net_bps:-1,always_wait_net_bps:0,veto_selected_net_bps:0},
    "5m":{n:1000,always_long_net_bps:"not_a_number",always_short_net_bps:3,always_wait_net_bps:0,veto_selected_net_bps:0},
  }}};
  assert.equal(parsePublicQualityProof(bad,now).horizons.length,0);
});
test("model-edge missing expectancy is unknown, not zero",()=>{
  const proof=parsePublicEdgeProof({model_version:"v0.3",generated_at:"2026-10-10T11:00:00Z",horizon:"300s",sample_size:4992,verdict:"WATCH",expectancy_bps:null,profit_factor:null},now);
  assert.equal(proof.status,"CURRENT");
  assert.equal(proof.verdict,"WATCH");
  assert.equal(proof.expectancy,null);
  assert.equal(proof.profitFactor,null);
  assert.equal(parsePublicEdgeProof({generated_at:"2099-01-01T00:00:00Z"},now).status,"UNAVAILABLE");
});
test("timestamped case links admit safe immutable slugs and states only",()=>{
  const good={proof_slug:"btc-20261010-120000-abcd",symbol:"BTC",observed_at:"2026-10-10T11:59:00Z",decision:"WAIT",summary_code:"EDGE_NOT_PROVEN",event_kind:"THESIS_UPDATED"};
  const trace=parsePublicDecisionTrace(good);
  assert.equal(trace.slug,good.proof_slug);
  assert.equal(trace.decision,"WAIT");
  assert.equal(parsePublicDecisionTrace({...good,proof_slug:"../admin"}),null);
  assert.equal(parsePublicDecisionTrace({...good,decision:"BUY NOW"}),null);
  assert.equal(parsePublicDecisionTrace({...good,observed_at:"no-date"}),null);
});
test("public report queries use only RLS-public sources and do not modify trading authority",()=>{
  const hook=readFileSync("src/data/intelligence/use-public-proof-of-intelligence.ts","utf8");
  const screen=readFileSync("src/routes/proof.tsx","utf8");
  const teaser=readFileSync("src/components/public/public-proof-teaser.tsx","utf8");
  const home=readFileSync("src/routes/index.tsx","utf8");
  const nav=readFileSync("src/components/public/public-nav.tsx","utf8");
  assert.match(hook,/veto_decision_quality_latest/);
  assert.match(hook,/veto_proof_edge_latest/);
  assert.match(hook,/veto_live_decision_history/);
  assert.doesNotMatch(hook,/veto_user_decision_memory|service_role|\.insert\(|\.update\(/);
  assert.match(screen,/createFileRoute\("\/proof"\)/);
  assert.match(home,/<PublicProofTeaser\s*\/>/);
  assert.match(nav,/to:\s*"\/proof"/);
  assert.match(teaser,/to="\/proof"/);
});
