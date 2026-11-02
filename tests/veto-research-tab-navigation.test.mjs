import assert from "node:assert/strict";
import test from "node:test";
import { RESEARCH_TAB_IDS, nextResearchTab } from "../src/domain/research-tab-navigation.ts";

test("all six research modes have one stable order", () => {
  assert.deepEqual([...RESEARCH_TAB_IDS], [
    "overview", "market", "discovery", "prospective", "factory", "governance",
  ]);
  assert.equal(new Set(RESEARCH_TAB_IDS).size, 6);
});

test("right and down arrow activate the next research mode with wraparound", () => {
  assert.equal(nextResearchTab("overview", "ArrowDown"), "market");
  assert.equal(nextResearchTab("discovery", "ArrowRight"), "prospective");
  assert.equal(nextResearchTab("governance", "ArrowRight"), "overview");
});

test("left and up arrow activate the preceding mode with wraparound", () => {
  assert.equal(nextResearchTab("overview", "ArrowLeft"), "governance");
  assert.equal(nextResearchTab("market", "ArrowUp"), "overview");
  assert.equal(nextResearchTab("factory", "ArrowLeft"), "prospective");
});

test("Home and End jump to boundaries without leaving research", () => {
  for (const id of RESEARCH_TAB_IDS) {
    assert.equal(nextResearchTab(id, "Home"), "overview");
    assert.equal(nextResearchTab(id, "End"), "governance");
  }
});

test("ordinary typing, Enter and Tab are never hijacked", () => {
  for (const key of ["Tab", "Enter", "Escape", "a", "ArrowSpace", "Shift"]) {
    assert.equal(nextResearchTab("overview", key), null);
  }
});

test("all keys select only registered modes and never generate routes or trades", () => {
  for (const id of RESEARCH_TAB_IDS) {
    for (const key of ["ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight", "Home", "End"]) {
      assert.ok(RESEARCH_TAB_IDS.includes(nextResearchTab(id, key)), id + " " + key);
    }
  }
});
