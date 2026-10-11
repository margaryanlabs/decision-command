import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (file) => readFileSync(file, "utf8");
const lab = read("src/routes/experience-lab.tsx");
const navigation = read("src/components/public/public-nav.tsx");
const landing = read("src/routes/index.tsx");
const explorer = read("src/routes/explore.tsx");
const onboarding = read("src/components/public/veto-first-visit.tsx");
test("public experience lab is a route and reachable from public discovery", () => {
  assert.match(lab, /createFileRoute\("\/experience-lab"\)/);
  assert.match(navigation, /to: "\/experience-lab"/);
  assert.match(landing, /to="\/experience-lab"/);
  assert.match(explorer, /href: "\/experience-lab"/);
  assert.match(onboarding, /\/experience-lab/);
});
test("a single demo flow reuses the three independent sandbox modules and explicit risk model", () => {
  assert.match(lab, /MarketMiniTerminal/);
  assert.match(lab, /RiskMiniFirewall/);
  assert.match(lab, /ResearchMiniLab/);
  assert.match(lab, /calculateTrainingFirewall/);
  for (const mode of ["market","risk","research","memory"]) assert.ok(lab.includes('"' + mode + '"'));
});
test("local training memory is limited and exported on demand, never sent to a backend", () => {
  assert.match(lab, /LOCAL_LIMIT = 6/);
  assert.match(lab, /new Blob/);
  assert.match(lab, /URL\.createObjectURL/);
  assert.match(lab, /PUBLIC OBSERVATIONS ARE NOT INCLUDED/);
  assert.match(lab, /NO LIVE TRADES/);
  assert.doesNotMatch(lab, /fetch\(|\.insert\(|\.upsert\(|\bapi\.payments\b/);
});
test("VETO Experience Lab promises no real live trading authority", () => {
  assert.match(lab, /Никаких торговых рекомендаций/);
  assert.match(lab, /No trading advice/);
  assert.match(lab, /Two isolated layers/);
  assert.match(lab, /marketView==="observed"/);
  assert.match(lab, /marketView==="simulation"/);
  assert.match(lab, /real trade authority|real trading|execution/i);
});
