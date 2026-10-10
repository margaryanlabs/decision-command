import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

test("Financial Frontier publication ledger is scientifically truthful",()=>{
  assert.doesNotThrow(()=>execFileSync(process.execPath,["scripts/validate-frontier-ledger.mjs"],{encoding:"utf8"}));
});
test("public scientific route provides evidence boundaries rather than live-data claims",()=>{
  const route=readFileSync("src/routes/frontier.tsx","utf8");
  const nav=readFileSync("src/components/public/public-nav.tsx","utf8");
  const research=readFileSync("src/routes/_shell.intelligence.tsx","utf8");
  assert.match(route,/createFileRoute\("\/frontier"\)/);
  assert.match(route,/cache: "no-store"/);
  assert.match(route,/INCONCLUSIVE/);
  assert.match(route,/AWAITING_DATA/);
  assert.match(route,/No direct L2 historical test/);
  assert.doesNotMatch(route,/Math\.random\(/);
  assert.match(nav,/to="\/frontier"/);
  assert.match(research,/to="\/frontier"/);
});
