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
  assert.match(nav,/to:\s*"\/frontier"/);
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

test("E2A and E2B research cards preserve empirical negative flow and overlap caution",()=>{
  const ledger=JSON.parse(readFileSync("public/research/frontier-ledger.json","utf8"));
  const e2a=ledger.studies.find(s=>s.id==="E2A");
  const e2b=ledger.studies.find(s=>s.id==="E2B");
  assert.ok(e2a&&e2b,"Both empirical studies must be published together");
  assert.equal(e2a.data_class,"REAL_HISTORICAL");
  assert.equal(e2b.data_class,"REAL_HISTORICAL");
  assert.equal(e2a.status,"INCONCLUSIVE");
  assert.equal(e2b.status,"NOT_CONFIRMED");
  assert.equal(e2a.observations,2685);
  assert.equal(e2b.observations,2685);
  assert.ok(e2a.challenger_brier>e2a.baseline_brier);
  assert.ok(e2b.challenger_brier>e2b.baseline_brier);
  assert.ok(e2b.delta_ci_95[0]>0,"Do not claim flow helps when the interval is detrimental");
  assert.match(e2b.result_ru,/99,52%/);
  assert.match(e2b.result_en,/99\.52%/);
  assert.match(e2b.result_en,/NOT independent/);
  const view=readFileSync("src/routes/frontier.tsx","utf8");
  assert.match(view,/study\.delta_ci_95\[0\] > 0/);
  assert.match(view,/worsened Brier/);
});

test("E2C journal and notebook distinguish a real-market exploratory result from a discovery",()=>{
  const record=JSON.parse(readFileSync("public/research/frontier-ledger.json","utf8"));
  const e2c=record.studies.find(s=>s.id==="E2C");
  assert.ok(e2c);
  assert.equal(e2c.status,"EXPLORATORY");
  assert.equal(e2c.type,"HISTORICAL_TEST");
  assert.equal(e2c.observations,2685);
  assert.equal(e2c.data_class,"REAL_HISTORICAL");
  assert.ok(e2c.challenger_brier < e2c.baseline_brier);
  assert.ok(e2c.delta_ci_95[1]<0,"Historical Brier difference interval must be accurately reported");
  assert.equal(e2c.source,"https://github.com/margaryanlabs/decision-command/pull/472");
  assert.match(e2c.result_ru,/нового закона не доказано/);
  assert.match(e2c.result_en,/no new market law/i);
  const page=readFileSync("src/routes/frontier_.e2c.tsx","utf8");
  assert.match(page,/createFileRoute\("\/frontier_\/e2c"\)/);
  assert.match(page,/NO LAW ESTABLISHED/);
  assert.match(page,/99\.78/);
  assert.match(page,/219/);
  assert.match(page,/254/);
  assert.match(page,/0\.6915/);
  assert.match(page,/model retraining/);
  assert.doesNotMatch(page,/Math\.random\(/);
  const ledgerPage=readFileSync("src/routes/frontier.tsx","utf8");
  assert.match(ledgerPage,/to="\/frontier\/e2c"/);
  assert.match(ledgerPage,/EXPLORATORY/);
});

test("E2D prospective protocol is displayed with no fictional measurements",()=>{
  const ledger=JSON.parse(readFileSync("public/research/frontier-ledger.json","utf8"));
  const e2d=ledger.studies.find(s=>s.id==="E2D");
  assert.ok(e2d);
  assert.equal(e2d.type,"PROSPECTIVE_STUDY");
  assert.equal(e2d.data_class,"PROSPECTIVE_PROTOCOL");
  assert.equal(e2d.status,"AWAITING_DATA");
  assert.equal(e2d.observations,null);
  assert.equal(e2d.baseline_brier,null);
  assert.equal(e2d.challenger_brier,null);
  assert.equal(e2d.delta_ci_95,null);
  assert.equal(e2d.source,"https://github.com/margaryanlabs/decision-command/pull/502");
  assert.match(e2d.result_en,/NO E2D outcome exists/);
  const page=readFileSync("src/routes/frontier_.e2d.tsx","utf8");
  assert.match(page,/createFileRoute\("\/frontier_\/e2d"\)/);
  assert.match(page,/NO OUTCOMES/);
  assert.match(page,/720/);
  assert.match(page,/2,160/);
  assert.match(page,/10 NOV/);
  assert.doesNotMatch(page,/Math\.random\(/);
  const journal=readFileSync("src/routes/frontier.tsx","utf8");
  assert.match(journal,/to="\/frontier\/e2d"/);
  assert.match(journal,/Future results do not yet exist/);
});
