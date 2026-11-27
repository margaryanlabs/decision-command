import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readChartWorkspace } from "../src/domain/chart-workspace.ts";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const workspace = read("src/components/charts/veto-chart-workspace.tsx");
const shell = read("src/components/charts/veto-charts-experience.tsx");
const command = read("src/components/charts/veto-terminal-v18.tsx");
const cockpit = read("src/components/charts/veto-decision-cockpit.tsx");

test("single chart is the default; two and four are opt-in, and persisted layout stays user-owned", () => {
  assert.equal(readChartWorkspace(null).size, 1);
  assert.equal(readChartWorkspace({ size: 2 }).size, 2);
  assert.equal(readChartWorkspace({ size: 4 }).size, 4);
  assert.match(workspace, /localStorage\.setItem\(CHART_WORKSPACE_KEY/);
  assert.match(workspace, /if \(workspace\.size === 1\) return null/);
  assert.match(workspace, /data-close-comparison/);
  assert.match(workspace, /size: 1/);
  assert.match(shell, /previous\.size > 1 \? 1 : 2/);
});

test("compact comparison controls work independently of buried advanced layout controls", () => {
  assert.match(command, /data-comparison-toggle aria-pressed=\{comparisonEnabled\}/);
  assert.match(command, /onClick=\{onCompareToggle\}/);
  assert.match(command, /Close comparison charts/);
  assert.match(command, /Open comparison chart/);
  assert.match(shell, /comparisonAvailable=\{!replay && !focus\}/);
  assert.match(shell, /data-chart-workspace-layout/);
  assert.match(workspace, /Close comparison charts/);
});

test("comparison values are from real closed candles, source status, and the displayed window", () => {
  assert.match(workspace, /canReadWorkspaceCandle\(bar, interval, requestedAt\)/);
  assert.match(workspace, /status: isChartCloseCurrent/);
  assert.match(workspace, /data-comparison-price-axis="true"/);
  assert.match(workspace, /formatVetoPrice\(high\)/);
  assert.match(workspace, /formatVetoPrice\(low\)/);
  assert.match(workspace, /firstClose > 0 && lastClose !== null/);
  assert.match(workspace, /lastClose \/ firstClose - 1/);
  assert.match(workspace, /Change between the first and last displayed closed candles/);
  assert.doesNotMatch(workspace, /submitOrder|placeOrder|executeOrder/);
});

test("WAIT and WATCH are explicitly differentiated; conditional status never authorizes orders", () => {
  assert.match(cockpit, /WATCH means an unconfirmed scenario under observation/);
  assert.match(cockpit, /The main VETO WAIT is correct/);
  assert.match(cockpit, /SETUP confirms the chart condition only/);
  assert.match(cockpit, /data-cockpit-authority-note/);
  assert.match(cockpit, /data-trade-authorized="false"/);
  assert.doesNotMatch(cockpit, /submitOrder|placeOrder|executeOrder/);
});


test("comparison candle receipts are scoped and lose current status when the source stalls",()=>{
 assert.match(workspace,/const scope=JSON.stringify\(\[symbol,interval,limit\]\)/);
 assert.match(workspace,/setSnapshot\(\{\.\.\.loading,scope\}\)/);
 assert.match(workspace,/previous\.scope===scope/);
 assert.match(workspace,/setSnapshot\(\{ rows, fetchedAt, scope, status:/);
 assert.match(workspace,/enabled&&symbol&&snapshot\.scope===scope\?snapshot:loading/);
 assert.match(workspace,/rawStatus==="current"&&\(!isChartSourceFetchRecent\(fetchedAt\?\?0,observedAt\)/);
 assert.match(workspace,/isChartCloseCurrent\(rows\.at\(-1\)\?\.closeTime\?\?null,pane\.interval,observedAt\)/);
 assert.match(workspace,/status==="current" && windowChange !== null/);
 const multivenue=read("src/data/market/veto-multivenue-market-stream.ts");
 assert.match(multivenue,/volumeObservation:emptyVetoLiveMarket\(feed\.quote\)\.volumeObservation/);
});
