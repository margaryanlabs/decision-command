import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  TOOL_GROUPS,
  matchesWorkspacePath,
  resolveWorkspaceMode,
} from "../src/domain/veto-workspace-taxonomy.ts";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const nav = read("../src/components/shell/nav.ts");
const shell = read("../src/components/shell/app-shell.tsx");
const palette = read("../src/components/shell/command-palette.tsx");
const account = read("../src/components/account/my-veto-nav.tsx");

function destinations(name) {
  const block = nav.match(new RegExp("export const " + name + ": NavItem\\[\\] = \\[([\\s\\S]*?)\\];"));
  assert.ok(block, name + " registry is present");
  return [...block[1].matchAll(/to:\s*"(\/[^"]+)"/g)].map((match) => match[1]);
}

test("each secondary/advanced route belongs to exactly one shared workspace group", () => {
  const expected = [...destinations("SECONDARY_NAV"), ...destinations("ADVANCED_NAV")].sort();
  const actual = TOOL_GROUPS.flatMap((group) => group.paths).sort();
  assert.equal(new Set(expected).size, expected.length, "sidebar destinations must be unique");
  assert.equal(new Set(actual).size, actual.length, "group taxonomy must not repeat destinations");
  assert.deepEqual(actual, expected, "a new destination must be classified once");
});

test("all shell and search navigation consume the same group taxonomy", () => {
  assert.match(shell, /import \{ TOOL_GROUPS, matchesWorkspacePath, primaryVetoDestination, resolveVetoSpace, resolveWorkspaceMode \}/);
  assert.match(shell, /TOOL_GROUPS\.map\(/);
  assert.match(shell, /resolveWorkspaceMode\(pathname, authenticated\)/);
  assert.match(shell, /aria-expanded=\{expandedGroup === group\.id\}/);
  assert.match(shell, /useId\(\)/);
  assert.match(palette, /import \{ TOOL_GROUPS \}/);
  assert.match(palette, /groupedTools\.map\(/);
  assert.match(palette, /FOOTER_NAV\.map\(/);
});

test("route matching honors segment boundaries and does not authorize access", () => {
  assert.equal(matchesWorkspacePath("/risk", "/risk"), true);
  assert.equal(matchesWorkspacePath("/risk/details", "/risk"), true);
  assert.equal(matchesWorkspacePath("/risk-check", "/risk"), false);
  assert.equal(matchesWorkspacePath("/markets-copy", "/markets"), false);
  assert.equal(resolveWorkspaceMode("/risk", false), "public");
  assert.equal(resolveWorkspaceMode("/operator-today", true), "operations");
  assert.equal(resolveWorkspaceMode("/markets", true), "market");
  assert.equal(resolveWorkspaceMode("/asset/BTC", true), "market");
  assert.equal(resolveWorkspaceMode("/paper-trading", true), "capital");
  assert.equal(resolveWorkspaceMode("/terminal/BTC", true), "capital");
  assert.equal(resolveWorkspaceMode("/risk", true), "capital");
  assert.equal(resolveWorkspaceMode("/research-terminal", true), "research");
  assert.equal(resolveWorkspaceMode("/research-prospective", true), "research");
  assert.equal(resolveWorkspaceMode("/eye", true), "research");
  assert.equal(resolveWorkspaceMode("/behavior-memory", true), "learn");
  assert.equal(resolveWorkspaceMode("/profile", true), "account");
  assert.equal(resolveWorkspaceMode("/runtime", true), "system");
  assert.equal(resolveWorkspaceMode("/app", true), "decision");
});

test("Russian My VETO controls have correctly localized security labels", () => {
  assert.match(account, /en: "Security", ru: "Безопасность"/);
  assert.match(account, /Личный центр управления/);
});

test("language selector discloses partial locale coverage", () => {
  const i18n = read("../src/lib/i18n.tsx");
  assert.match(shell, /localeSelectLabel\(option\.code, option\.label\)/);
  assert.match(shell, /Preview language: untranslated sections appear in English/);
  assert.match(i18n, /paperTrading: \{ en: "Paper Trading", ru: "Учебная торговля" \}/);
  assert.match(i18n, /edgeLab: \{ en: "Edge Lab", ru: "Лаборатория преимуществ" \}/);
});
