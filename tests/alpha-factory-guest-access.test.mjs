import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("experimental Alpha Factory is a guest-accessible, offline-only shell route", () => {
  const shell = readFileSync("src/routes/_shell.tsx", "utf8");
  const nav = readFileSync("src/components/shell/nav.ts", "utf8");
  const route = readFileSync("src/routes/_shell.alpha-factory.tsx", "utf8");
  assert.match(shell, /pathname === "\/alpha-factory"/);
  assert.match(shell, /if \(isPublicShellRoute\(pathname\)\)/);
  assert.match(shell, /if \(!auth\.authenticated\)/);
  assert.doesNotMatch(shell, /pathname === "\/portfolio" \|\| pathname === "\/alpha-factory"/);
  assert.match(nav, /export const PUBLIC_NAV:[\s\S]*to: "\/alpha-factory"/);
  assert.match(route, /createFileRoute\("\/_shell\/alpha-factory"\)/);
  assert.match(route, /evaluateArena/);
  assert.doesNotMatch(route, /useConsolidatedAccounts|useBotControl|sendOrder|placeOrder|createClient\(/);
});
test("guest access does not expand to account, portfolio, bots or model governance", () => {
  const shell = readFileSync("src/routes/_shell.tsx", "utf8");
  const publicPredicate = shell.match(/function isPublicShellRoute\(pathname: string\) \{([\s\S]*?)\n\}/)?.[1];
  assert.ok(publicPredicate);
  for (const privatePath of ["/portfolio", "/bots", "/models", "/risk", "/account", "/runtime", "/intelligence"]) {
    assert.ok(!publicPredicate.includes(`pathname === "${privatePath}"`));
  }
});
