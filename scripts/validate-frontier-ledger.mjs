/**
 * Financial Frontier editorial release gate.
 * Run before publishing ledger changes. A new study is a provenance-backed
 * editorial event, NEVER an automatically inferred scientific discovery.
 */
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const file = "public/research/frontier-ledger.json";
const ledger = JSON.parse(readFileSync(file, "utf8"));
assert.equal(ledger.schema_version, "frontier-public-v1");
assert.ok(Number.isFinite(Date.parse(ledger.published_at)));
assert.equal(ledger.publication_mode, "VERSIONED_EDITORIAL_LEDGER");
assert.ok(Array.isArray(ledger.studies) && ledger.studies.length>0);
assert.ok(Array.isArray(ledger.frontiers) && ledger.frontiers.length>=3);
const seen=new Set();
const statuses=new Set(["NOT_CONFIRMED","INCONCLUSIVE","AWAITING_DATA","EXPLORATORY"]);
for(const s of ledger.studies){
  assert.ok(typeof s.id==="string"&&/^[A-Z][A-Z0-9]{0,15}$/.test(s.id));
  assert.ok(!seen.has(s.id),"Duplicate study "+s.id);seen.add(s.id);
  assert.ok(statuses.has(s.status),"Unexpected status requires reviewed schema migration: "+s.status);
  assert.ok(typeof s.title_ru==="string"&&s.title_ru.length>12);
  assert.ok(typeof s.title_en==="string"&&s.title_en.length>12);
  assert.ok(Number.isFinite(Date.parse(s.date+"T00:00:00Z")));
  assert.ok(Date.parse(s.date+"T00:00:00Z")<=Date.parse(ledger.published_at));
  assert.ok(/^https:\/\/github\.com\/margaryanlabs\/decision-command\//.test(s.source),"No verifiable study provenance "+s.id);
  assert.ok(s.data_class==="REAL_HISTORICAL"||s.data_class==="NO_DIRECT_L2_TEST"||s.data_class==="PROSPECTIVE_PROTOCOL");
  if(s.data_class==="NO_DIRECT_L2_TEST"||s.data_class==="PROSPECTIVE_PROTOCOL"){
    if(s.data_class==="PROSPECTIVE_PROTOCOL"){
      assert.equal(s.status,"AWAITING_DATA","Future experiments may not show established outcomes");
      assert.ok(s.type==="PROSPECTIVE_STUDY");
      assert.ok(s.result_en.includes("NO E2D outcome exists"));
    }
    assert.equal(s.observations,null,"Untested L2 must not display a sample count");
    assert.equal(s.baseline_brier,null,"Untested L2 must not display a score");
    assert.equal(s.challenger_brier,null,"Untested L2 must not display a score");
    assert.equal(s.delta_ci_95,null,"Untested L2 must not display fake intervals");
  }else{
    assert.ok(Number.isSafeInteger(s.observations)&&s.observations>0);
    for(const score of [s.baseline_brier,s.challenger_brier]){
      assert.ok(typeof score==="number"&&score>=0&&score<=1&&Number.isFinite(score));
    }
    assert.ok(Array.isArray(s.delta_ci_95)&&s.delta_ci_95.length===2&&
      s.delta_ci_95.every(Number.isFinite)&&s.delta_ci_95[0]<=s.delta_ci_95[1]);
    if(s.status==="INCONCLUSIVE"){
      assert.ok(s.delta_ci_95[0]<=0&&s.delta_ci_95[1]>=0,
        "An inconclusive incremental effect must have uncertainty crossing zero");
    }
    if(s.status==="EXPLORATORY"){
      assert.ok(s.data_class==="REAL_HISTORICAL" && s.observations>0 &&
        s.source.includes("/pull/"),"Exploratory claim requires a real observational source");
    }
    if(s.status==="NOT_CONFIRMED"){
      assert.ok(s.challenger_brier>=s.baseline_brier ||
        (s.delta_ci_95[0]<=0&&s.delta_ci_95[1]>=0),
        "A negative result must not be relabeled as unsupported success");
    }
  }
}
assert.equal(ledger.lab_bridge.status,"DRAFT_RESEARCH_BRANCH",
  "Do not imply the AI Research Laboratory is running or deployed");
assert.equal(ledger.lab_bridge.source,"https://github.com/margaryanlabs/decision-command/pull/449");
console.log("Financial Frontier editorial ledger valid:",ledger.studies.length,"study records");
