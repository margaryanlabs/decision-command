import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const endpoint=readFileSync("src/routes/api.helix-access.ts","utf8");
const gate=readFileSync("src/components/charts/veto-helix-member-gate.tsx","utf8");
const server=readFileSync("src/lib/veto-helix-paid-access.server.ts","utf8");
const live=readFileSync("src/lib/veto-charts-live-execution.server.ts","utf8");

test("HELIX public UI grant reuses authenticated owner's server HELIX access",()=>{
  assert.match(endpoint,/GET:async/);
  assert.match(endpoint,/verifyVetoChartsUser\(request\)/);
  assert.match(endpoint,/checkHelixPrivateAccess\(owner.id\)/);
  assert.match(endpoint,/helixGranted:access==="GRANTED"/);
  assert.match(endpoint,/liveOrderAuthorized:false/);
  assert.match(endpoint,/ACCESS_UNAVAILABLE/);
  assert.match(endpoint,/private, no-store/);
  assert.doesNotMatch(endpoint,/POST:async|execute-mainnet-pilot|bot-start|service_role|apiKey|clientPlan/);
});
test("exact owner pilot and live order authority are checked by the same server gate",()=>{
  assert.match(server,/exactOwnerHelixPilotAccess\(ownerId,process.env\)/);
  assert.match(server,/resolveHelixPrivateAccess\(ownerId,data\)/);
  assert.match(live,/checkHelixPrivateAccess\(ownerId\)==="GRANTED"/);
  assert.match(live,/managedLiveTradingHostEnabled\(market\)/);
});
test("client refuses forged grant shape or unverifiable access",()=>{
  assert.match(gate,/fetch\("\/api\/helix-access"/);
  assert.match(gate,/Authorization: "Bearer " \+ identity.token/);
  assert.match(gate,/data\["source"\]!=="HELIX_OWNER_SERVER_ACCESS"/);
  assert.match(gate,/data\["liveOrderAuthorized"\]!==false/);
  assert.match(gate,/typeof data\["helixGranted"\]!=="boolean"/);
  assert.match(gate,/phase: data\["helixGranted"\] \? "member" : "nonmember"/);
  assert.match(gate,/if \(phase === "unavailable"\)/);
  assert.match(gate,/VetoHelixProtectiveAccess/);
  assert.doesNotMatch(gate,/localStorage|sessionStorage|\.from\("vc_billing_memberships"\)/);
});
