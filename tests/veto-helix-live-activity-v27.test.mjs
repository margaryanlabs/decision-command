import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const pulse=readFileSync("src/components/charts/veto-helix-runtime-pulse.tsx","utf8");
const workspace=readFileSync("src/components/charts/veto-execution-workspace.tsx","utf8");
const server=readFileSync("src/lib/veto-charts-live-execution.server.ts","utf8");

test("HELIX runtime pulls existing owner-scoped futures ledger, not paper data",()=>{
  assert.match(pulse,/request\("\?view=futures-ledger"\)/);
  assert.match(pulse,/request\("\?view=bots"\)/);
  assert.match(server,/vc_live_read_managed_futures_ledger/);
  assert.match(server,/p_owner:ownerId/);
  assert.match(pulse,/event\["strategy"\]==="HELIX"/);
  assert.match(pulse,/setData\(\{accounts:confirmedAccounts,runs:botRuns,hostDispatch,/);
  assert.match(workspace,/VetoManagedFuturesLedger ru=\{ru\} helix=\{helix\}/);
});

test("live activity uses no invented returns or synthetic execution count",()=>{
  assert.match(pulse,/ledgerAvailable=false/);
  assert.match(pulse,/ledgerCount=0/);
  assert.match(pulse,/recent=entries.slice\(0,3\)/);
  assert.match(pulse,/Ledger records do not prove net trading performance/);
  assert.match(pulse,/Spot orders are shown separately in Exchange Hub/);
  assert.doesNotMatch(pulse,/mockPnL|syntheticReturns|Math.random|guaranteedProfit/);
  assert.doesNotMatch(pulse,/bot-start|execute-mainnet-pilot|method:"POST"/);
});

test("HELIX execution desk presents true source integrity while bot control remains separate",()=>{
  assert.match(workspace,/\{helix && <VetoHelixRuntimePulse ru=\{ru\}\/>\}/);
  assert.match(workspace,/<VetoLiveBotControls ru=\{ru\} helix=\{helix\}\/>/);
  assert.match(workspace,/Server authorization/);
  assert.match(pulse,/A configured run is not an executed order/);
});
