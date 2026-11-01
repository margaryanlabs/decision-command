import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const nav = read("../src/components/shell/nav.ts");
const shell = read("../src/components/shell/app-shell.tsx");
const account = read("../src/components/account/my-veto-nav.tsx");

function destinations(name) {
  const block = nav.match(new RegExp("export const " + name + ": NavItem\\[\\] = \\[([\\s\\S]*?)\\];"));
  assert.ok(block, name + " registry is present");
  return [...block[1].matchAll(/to:\\s*"(\\/[^"]+)"/g)].map((match) => match[1]);
}

test("every secondary/advanced workspace belongs to exactly one shell group", () => {
  const expected = [...destinations("SECONDARY_NAV"), ...destinations("ADVANCED_NAV")].sort();
  const groups = shell.match(/const TOOL_GROUPS = \\[([\\s\\S]*?)\\] as const;/);
  assert.ok(groups, "shell taxonomy is present");
  const actual = [...groups[1].matchAll(/"(\\/[a-z-]+)"/g)].map((match) => match[1]).sort();
  assert.equal(new Set(expected).size, expected.length, "nav destinations must be unique");
  assert.equal(new Set(actual).size, actual.length, "tool groups must not repeat destinations");
  assert.deepEqual(actual, expected, "tool groups may not hide or invent destinations");
});

test("Russian My VETO controls have correctly localized security labels", () => {
  assert.match(account, /en: "Security", ru: "Безопасность"/);
  assert.match(account, /Личный центр управления/);
});
