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

test("E1B notebook is source-backed and cannot display synthetic findings as market alpha",()=>{
  const notebook=readFileSync("src/routes/frontier_.e1b.tsx","utf8");
  const journal=readFileSync("src/routes/frontier.tsx","utf8");
  const ledger=JSON.parse(readFileSync("public/research/frontier-ledger.json","utf8"));
  const e1b=ledger.studies.find(s=>s.id==="E1B");
  assert.ok(e1b);
  assert.equal(e1b.status,"AWAITING_DATA");
  assert.equal(e1b.observations,null);
  assert.equal(e1b.baseline_brier,null);
  assert.equal(e1b.challenger_brier,null);
  assert.equal(e1b.source,"https://github.com/margaryanlabs/decision-command/pull/453");
  assert.match(notebook,/createFileRoute\("\/frontier_\/e1b"\)/);
  assert.match(notebook,/CONCEPTUAL SCHEMATIC \/ NOT MARKET DATA/);
  assert.match(notebook,/NO HISTORICAL L2 RESULT/);
  assert.match(notebook,/11 SYNTHETIC/);
  assert.match(journal,/to="\/frontier\/e1b"/);
  assert.doesNotMatch(notebook,/Math\.random\(/);
});
