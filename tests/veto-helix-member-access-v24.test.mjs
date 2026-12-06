import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { verifiedHelixDisplayAccess } from "../src/domain/veto-helix-verified-access.ts";

const NOW = Date.parse("2026-11-23T12:00:00Z");
const before = "2026-11-01T00:00:00Z";
const future = "2026-12-01T00:00:00Z";

function paid(term="HELIX",status="active",until=future){
  return {
    ok:true,ready:true,paymentsReady:false,checkoutPlans:[],
    inviteCheckout:false,recurring:false,tier:"PRO",active:true,
    membership:{tier:term,cycle:"monthly",status,
      activeFrom:before,activeUntil:until,
      cancelAtPeriodEnd:status==="cancel_at_period_end"},
    orders:[],notifications:[],pendingPayableOrderId:null,
  };
}

test("billing snapshot helper recognizes only a verified active HELIX monthly term",()=>{
  assert.equal(verifiedHelixDisplayAccess(paid(),NOW),"HELIX_MEMBER");
  assert.equal(verifiedHelixDisplayAccess(paid("HELIX","cancel_at_period_end"),NOW),"HELIX_MEMBER");
  assert.equal(verifiedHelixDisplayAccess(paid("PRO"),NOW),"OTHER_PLAN");
  // The billing parser rejects contradictory snapshots (active=true with revoked status).
  // A verified inactive account is represented by FREE and a null membership.
  assert.equal(verifiedHelixDisplayAccess(paid("HELIX","revoked"),NOW),"UNVERIFIED");
  // An expired term claimed as active is contradictory, not a verified other plan.
  assert.equal(verifiedHelixDisplayAccess(paid("HELIX","active","2026-11-22T23:59:59Z"),NOW),"UNVERIFIED");
  assert.equal(verifiedHelixDisplayAccess(paid(),Date.parse(future)),"UNVERIFIED");
  assert.equal(verifiedHelixDisplayAccess(paid(),NOW+0.5),"UNVERIFIED");
});

test("client-side claims and invalid payment snapshots do not unlock HELIX",()=>{
  for(const invalid of [
    null,{},{"plan":"HELIX"},{"tier":"HELIX","active":true},
    { ...paid(),ready:false },
    { ...paid(),membership:{...paid().membership,cycle:"annual"} },
    { ...paid(),membership:{...paid().membership,activeFrom:"2026-11-24T00:00:00Z"} },
    { ...paid(),membership:{...paid().membership,cancelAtPeriodEnd:true} },
  ]) assert.notEqual(verifiedHelixDisplayAccess(invalid,NOW),"HELIX_MEMBER");
});

test("valid FREE billing snapshot retains public Research Explorer",()=>{
  const visitor={ok:true,ready:true,paymentsReady:false,checkoutPlans:[],
    recurring:false,active:false,tier:"FREE",membership:null,
    orders:[],notifications:[]};
  assert.equal(verifiedHelixDisplayAccess(visitor,NOW),"OTHER_PLAN");
});

test("earlier HELIX cockpit remains visible without paid UI gating while server trade access remains protected",()=>{
  const route=readFileSync("src/routes/helix-private.tsx","utf8");
  const gate=readFileSync("src/components/charts/veto-helix-member-gate.tsx","utf8");
  const api=readFileSync("src/routes/api.helix-access.ts","utf8");
  const server=readFileSync("src/lib/veto-charts-live-execution.server.ts","utf8");
  assert.match(route,/<nav className="vi-side"/);
  assert.match(route,/<VetoLiveWorkspace ru=\{ru\} helix/);
  assert.match(route,/<VetoHelixVenues ru=\{ru\}/);
  assert.match(route,/<VetoLiveBotControls ru=\{ru\} helix/);
  assert.doesNotMatch(route,/<VetoHelixMemberGate ru=\{ru\}>/);
  assert.match(api,/verifyVetoChartsUser\(request\)/);
  assert.match(api,/checkHelixPrivateAccess\(owner.id\)/);
  assert.match(server,/checkHelixPrivateAccess/);
  assert.match(gate,/fetch\("\/api\/helix-access"/);
  assert.match(gate,/Authorization: "Bearer " \+ identity.token/);
  assert.match(gate,/data\["helixGranted"\] \? "member" : "nonmember"/);
  assert.match(gate,/data\["liveOrderAuthorized"\]!==false/);
  assert.match(gate,/if \(phase === "member"\) return <>{children}<\/>/);
  assert.match(gate,/setIdentity\(session\?\.user\.id/);
  assert.match(gate,/request.abort\(\)/);
  assert.match(gate,/if \(phase === "unavailable"\)/);
  assert.match(gate,/<HelixResearchEvidence ru=\{ru\}\/>/);
  assert.doesNotMatch(gate,/localStorage|sessionStorage|\.from\("vc_billing_memberships"\)/);
});

test("runtime pulse is read-only and does not equate bot setup with exchange fills",()=>{
  const pulse=readFileSync("src/components/charts/veto-helix-runtime-pulse.tsx","utf8");
  const workspace=readFileSync("src/components/charts/veto-execution-workspace.tsx","utf8");
  assert.match(pulse,/\/api\/charts-live/);
  assert.match(pulse,/\?view=bots/);
  assert.match(pulse,/Not proof of trade permission/);
  assert.match(pulse,/A configured run is not an executed order/);
  assert.doesNotMatch(pulse,/method:"POST"|method: "POST"|execute-mainnet-pilot|bot-start/);
  assert.match(workspace,/\{helix && <VetoHelixRuntimePulse ru=\{ru\}\/>\}/);
});

test("HELIX access and runtime presentation are responsive and local",()=>{
  const gateCss=readFileSync("src/components/charts/veto-helix-member-gate.css","utf8");
  const pulseCss=readFileSync("src/components/charts/veto-helix-runtime-pulse.css","utf8");
  for(const css of [gateCss,pulseCss]){
    assert.match(css,/\[data-veto-helix-workspace\]/);
    assert.match(css,/@media\(max-width:620px\)/);
    assert.equal((css.match(/\{/g)||[]).length,(css.match(/\}/g)||[]).length);
  }
  assert.match(gateCss,/@media\(max-width:370px\)/);
});


test("HELIX public Explorer remains visible when Auth is not configured",()=>{
  const gate=readFileSync("src/components/charts/veto-helix-member-gate.tsx","utf8");
  assert.match(gate,/!clientReady \? "nonmember"/);
  assert.match(gate,/Research remains available/);
  assert.match(gate,/HELIX \/ RESEARCH EXPLORER/);
  assert.match(gate,/if \(phase === "member"\) return <>{children}<\/>/);
});
