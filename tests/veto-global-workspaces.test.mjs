import assert from "node:assert/strict";
import test from "node:test";
import {
  chartsWorkspaceDestination,
  isPublicResearchWorkspace,
} from "../src/domain/veto-charts-workspaces.ts";

test("commercial deep links select their owning workspace", () => {
  for (const [url, workspace] of [
    ["/charts/", "/veto-charts"],
    ["/veto-charts", "/veto-charts"],
    ["/asset/BRK.B", "/markets"],
    ["/world-macro", "/markets"],
    ["/treasury-rates", "/markets"],
    ["/invest", "/invest"],
    ["/ipo", "/invest"],
    ["/portfolio-ledger", "/portfolio"],
    ["/portfolio-performance/", "/portfolio"],
    ["/portfolio-scenarios", "/portfolio"],
    ["/scalp", "/scalp"],
    ["/eye", "/eye-lite"],
    ["/veto-ai", "/veto-ai"],
    ["/helix-private", "/helix-private"],
    ["/billing/checkout", "/pricing"],
  ]) {
    assert.equal(chartsWorkspaceDestination(url), workspace, url);
  }
});

test("public market research classification excludes protected account and research routes", () => {
  for (const path of [
    "/markets/", "/invest", "/scalp", "/portfolio-ledger", "/portfolio-performance",
    "/portfolio-scenarios", "/asset/AAPL", "/world-macro", "/treasury-rates", "/ipo",
  ]) {
    assert.equal(isPublicResearchWorkspace(path), true, path);
  }
  for (const path of [
    "/app", "/account", "/portfolio", "/risk", "/connections", "/ai", "/gods-eye",
    "/markets/import", "/asset/AAPL/edit", "/invest-private", "/billing/checkout",
  ]) {
    assert.equal(isPublicResearchWorkspace(path), false, path);
  }
});
