import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const gate=readFileSync("src/components/charts/veto-helix-member-gate.tsx","utf8");
const source=readFileSync("src/components/charts/veto-helix-protective-access.tsx","utf8");
const css=readFileSync("src/components/charts/veto-helix-protective-access.css","utf8");
const server=readFileSync("src/lib/veto-charts-live-execution.server.ts","utf8");

test("protective-only API is the owned HELIX emergency route, never a new order",()=>{
  assert.match(source,/\/api\/charts-live\?view=bots/);
  assert.match(source,/action:"bot-emergency"/);
  assert.match(source,/accountId:run.accountId,market:run.market,revision:0/);
  assert.match(source,/Authorization:"Bearer "\+identity.token/);
  assert.match(source,/relevantStates = \["RUNNING","ARMED","PAUSED"\]/);
  assert.doesNotMatch(source,/bot-start|bot-configure|execute-mainnet-pilot|bot-reset-emergency/);
  assert.match(source,/Stop not confirmed/);
  assert.match(source,/does not confirm that existing exchange positions are closed/i);
});

test("protective actions remain visible to signed-in members when billing is unresolved",()=>{
  assert.match(gate,/if \(phase === "checking"\)/);
  assert.match(gate,/if \(phase === "unavailable"\)/);
  assert.match(gate,/if \(phase === "member"\)/);
  const checks=(gate.match(/identity && <VetoHelixProtectiveAccess ru=\{ru\} identity=\{identity\}\/>/g)||[]).length;
  assert.equal(checks,3);
  assert.match(gate,/href="\/account\?view=exchange"/);
});

test("server emergency remains independent of live start grant",()=>{
  assert.match(server,/operation==="start"&&\(!managedLiveTradingHostEnabled/);
  assert.match(server,/operation==="start"\|\|body\["strategy"\]==="HELIX"/);
  assert.match(server,/p_operation:operation/);
  assert.match(css,/@media\(max-width:620px\)/);
  assert.equal((css.match(/\{/g)||[]).length,(css.match(/\}/g)||[]).length);
});
