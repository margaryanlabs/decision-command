import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {
  HELIX_RISK_HARD_CEILINGS,HELIX_RISK_PRESETS,
  createHelixRiskSelection,assessHelixRiskMandate,
} from "../src/domain/veto-helix-risk-mandate.ts";

test("HELIX risk profiles cannot exceed hard Paper caps or enable leverage/trading",()=>{
  for(const mode of ["CAPITAL_GUARD","BALANCED","DYNAMIC"]){
    const preset=HELIX_RISK_PRESETS[mode];
    assert.ok(preset.maxRiskPerTradePct<=HELIX_RISK_HARD_CEILINGS.perTradePct);
    assert.ok(preset.maxDailyStopPct<=HELIX_RISK_HARD_CEILINGS.dailyStopPct);
    assert.ok(preset.maxPeakDrawdownPct<=HELIX_RISK_HARD_CEILINGS.peakDrawdownPct);
    assert.ok(preset.maxGrossExposurePct<=HELIX_RISK_HARD_CEILINGS.grossExposurePct);
    assert.ok(preset.maxHoldingHours<=HELIX_RISK_HARD_CEILINGS.maxHoldingHours);
    assert.ok(preset.maxTradesPerDay<=HELIX_RISK_HARD_CEILINGS.maxTradesPerDay);
    assert.ok(preset.maxSpreadBps<=HELIX_RISK_HARD_CEILINGS.maxSpreadBps);
    assert.ok(preset.minBookDepthUsd>=HELIX_RISK_HARD_CEILINGS.minBookDepthUsd);
    assert.equal(preset.leverage,1);
    assert.equal(preset.allowsDisablingStop,false);
    assert.equal(preset.allowsLiveOrders,false);
    const selected=createHelixRiskSelection(mode);
    const result=assessHelixRiskMandate(selected,10_000,2);
    assert.equal(result.accepted,true,mode);
    assert.equal(result.mandate.paperOnly,true);
    assert.equal(result.mandate.enabledOnServer,false);
    assert.equal(result.mandate.savedToAccount,false);
    assert.equal(result.liveOrdersAllowed,false);
    assert.equal(result.lossIsGuaranteed,false);
  }
});
test("HELIX illustrative risk math includes round-trip assumed costs",()=>{
  const selection=createHelixRiskSelection("DYNAMIC");
  const result=assessHelixRiskMandate(selection,10_000,2);
  assert.equal(result.accepted,true);
  assert.equal(result.estimated.riskBudgetUsd,25);
  assert.ok(Math.abs(result.estimated.maxNotionalUsd-25/.022)<1e-7);
  assert.ok(Math.abs(result.estimated.estimatedLossAtPlannedStopUsd-25)<1e-7);
  assert.equal(result.estimated.dailyCircuitBreakerUsd,150);
  assert.equal(result.estimated.peakDrawdownCircuitBreakerUsd,600);
});
test("HELIX server maximums are not overridden by client-provided risk values",()=>{
  for(const mode of ["CAPITAL_GUARD","BALANCED","DYNAMIC"]){
    const preset=HELIX_RISK_PRESETS[mode];
    const s=createHelixRiskSelection(mode);
    for(const extra of [
      {riskPerTradePct:preset.maxRiskPerTradePct+.01},
      {dailyStopPct:preset.maxDailyStopPct+.1},
      {grossExposurePct:preset.maxGrossExposurePct+1},
    ]){
      const result=assessHelixRiskMandate({...s,...extra},10_000,2);
      assert.equal(result.accepted,false,mode);
      assert.equal(result.reason,"RISK_EXCEEDS_PROFILE");
    }
  }
});
test("HELIX risk draft rejects invalid values and unapproved assets",()=>{
  const base=createHelixRiskSelection("BALANCED");
  for(const bad of [
    {...base,riskPerTradePct:Infinity},
    {...base,riskPerTradePct:-.5},
    {...base,dailyStopPct:NaN},
    {...base,symbols:[]},
    {...base,symbols:["BTC","BTC"]},
    {...base,symbols:["DOGE"]},
    {...base,direction:"REVERSE"},
    {...base,grossExposurePct:0},
  ]){
    assert.equal(assessHelixRiskMandate(bad,10_000,2).accepted,false);
  }
  for(const badCapital of [0,99,NaN,Infinity,1e12])
    assert.equal(assessHelixRiskMandate(base,badCapital,2).accepted,false);
  for(const badStop of [0,.01,NaN,Infinity,25])
    assert.equal(assessHelixRiskMandate(base,10_000,badStop).accepted,false);
});
test("HELIX manual lower risk and direction/market limits are preserved",()=>{
  const s={...createHelixRiskSelection("DYNAMIC"),
    riskPerTradePct:.07,dailyStopPct:.4,grossExposurePct:7,
    direction:"LONG_ONLY",symbols:["ETH"]};
  const r=assessHelixRiskMandate(s,20_000,3);
  assert.equal(r.accepted,true);
  assert.equal(r.mandate.direction,"LONG_ONLY");
  assert.deepEqual(r.mandate.symbols,["ETH"]);
  assert.ok(Math.abs(r.estimated.riskBudgetUsd-14)<1e-10);
  assert.ok(r.estimated.maxNotionalUsd<=1400);
  assert.equal(r.estimated.dailyCircuitBreakerUsd,80);
});
test("HELIX premium settings UI persists owner-scoped DRAFT but never applies live Paper policy",()=>{
  const ui=readFileSync("src/components/charts/veto-helix-risk-mandate.tsx","utf8");
  const workspace=readFileSync("src/routes/helix-private.tsx","utf8");
  assert.match(ui,/assessHelixRiskMandate/);
  assert.match(ui,/createHelixRiskSelection/);
  assert.match(ui,/aria-pressed/);
  assert.match(ui,/onChange/);
  assert.match(ui,/PREVIEW|ПРЕДПРОСМОТР/);
  assert.match(ui,/не сохранены|not saved/);
  assert.match(ui,/vc_helix_paper_risk_drafts/);
  assert.match(ui,/\.upsert\(/);
  assert.match(ui,/getUser\(/);
  assert.match(ui,/db\.rpc\("vc_helix_has_paper_access"\)/);
  assert.match(ui,/access\.data!==true.*ACCESS_REQUIRED/);
  assert.match(ui,/status:"DRAFT",server_enforced:false/);
  assert.match(ui,/riskDraftState|draftStatus/);
  assert.doesNotMatch(ui,/\.rpc\((?!"vc_helix_has_paper_access"\))|placeOrder|apiSecret|localStorage|vc_helix_paper_qa_pilot_start/);
  assert.match(workspace,/VetoHelixRiskMandate/);
  assert.match(workspace,/<RiskMandate ru=\{ru\}\/>/);
  const css=readFileSync("src/components/charts/veto-helix-risk-mandate.css","utf8");
  assert.match(css,/@media\(max-width:/);
  assert.match(css,/prefers-reduced-motion/);
  assert.doesNotMatch(css,/#(?:a855f7|8b5cf6|7c3aed|9333ea|ffd700)/i);
});
