import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const code=(p)=>readFileSync(p,"utf8");

test("HELIX Command Center reads authenticated Charts owner rows, never fake performance",()=>{
  const source=code("src/components/charts/veto-helix-command-center.tsx");
  assert.match(source,/vetoChartsSupabase\(/);
  assert.match(source,/client\.auth\.getUser\(/);
  assert.match(source,/eq\("owner_user_id",owner\)/);
  assert.match(source,/eq\("run_id",active\.id\)/);
  assert.match(source,/vc_helix_paper_runs/);
  assert.match(source,/vc_helix_paper_ticks/);
  assert.ok(source.includes(String.raw`/^helix_funding_(BTC|ETH|SOL)_\d{13}$/`));
  assert.ok(!source.includes(String.raw`/^helix_funding_(BTC|ETH|SOL)_\\d{13}$/`));
  for(const variable of ["r","s","ev","f","fill","decision","open","state"]){
    const unsafe=new RegExp("\\b"+variable+"\\.(?:id|runId|ownerId|symbol|modeledFill|funding_rate|rateType|sequence)");
    assert.doesNotMatch(source,unsafe,"Unsafe dynamic JSON dot access: "+variable);
  }
  assert.match(source,/LEDGER_NOT_READY/);
  assert.match(source,/sourceIndependentlyAttested|Hash-linked journal|Хеш-последовательность/);
  assert.doesNotMatch(source,/placeOrder|executeOrder|localStorage|service_role|secretKey/);
  assert.doesNotMatch(source,/(?:MOCK_PNL|FAKE_PNL|SAMPLE_EQUITY|DUMMY_WIN_RATE)/);
});
test("HELIX read-only cockpit is reachable through VETO Bots",()=>{
  const collection=code("src/components/charts/veto-helix-collection.tsx");
  const account=code("src/components/charts/veto-charts-account.tsx");
  const workspace=code("src/routes/helix-private.tsx");
  assert.match(collection,/href="\/helix-private"/);
  assert.match(workspace,/VetoHelixCommandCenter/);
  assert.match(workspace,/<Ledger ru=\{ru\} view=\{view\}\/>/);
  assert.match(account,/charts-bots\?engine=helix/);
  assert.match(account,/<VetoAutoPaperLive/);
  assert.match(workspace,/view === "exchanges"/);
  // The earlier Command Center layout was the agreed public read-only workspace.
  // Trading/membership authority remains exclusively with authenticated server APIs.
  assert.match(workspace,/<nav className="vi-side"/);
  assert.match(workspace,/view === "risk"/);
  assert.match(workspace,/view === "positions"/);
  assert.doesNotMatch(workspace,/<VetoHelixMemberGate ru=\{ru\}>/);
  const server=code("src/lib/veto-charts-live-execution.server.ts");
  assert.match(server,/checkHelixPrivateAccess/);
});
test("HELIX new UI is isolated, responsive and uses no purple, neon or gold",()=>{
  for(const file of ["src/components/charts/veto-helix-command-center.css",
    "src/components/charts/veto-helix-collection.css"]){
    const style=code(file);
    assert.match(style,/@media\s*\(max-width:/);
    assert.match(style,/prefers-reduced-motion/);
    assert.doesNotMatch(style,/#(?:a855f7|8b5cf6|7c3aed|9333ea|6d28d9|ffd700)/i);
    assert.doesNotMatch(style,/\bpurple\b|\bgold\b|\bneon\b/i);
  }
});
test("HELIX QA bundle script pins project, requires fail-closed env and does not deploy",()=>{
  const script=code("scripts/package-veto-helix-qa-edge.mjs");
  assert.match(script,/gwkuwnjwlquolcnwlxug/);
  assert.match(script,/HELIX_PAPER_ENABLED/);
  assert.match(script,/HELIX_PAPER_MODE/);
  assert.match(script,/HELIX_PAPER_SCHEDULER_SECRET/);
  assert.match(script,/sha256/);
  assert.doesNotMatch(script,/deploy_edge_function|curl\s+.+supabase|pg_cron/);
  assert.match(code("package.json"),/package:helix-qa/);
});
test("HELIX QA migration is recorded separately and not picked up by prod migration folder",()=>{
  const reviewed=code("review/helix/qa-migration-20261115115126.sql");
  assert.match(reviewed,/gwkuwnjwlquolcnwlxug/);
  assert.match(reviewed,/vc_helix_paper_runs/);
  assert.match(reviewed,/ENABLE ROW LEVEL SECURITY/);
  assert.match(reviewed,/vc_helix_paper_commit/);
  assert.match(reviewed,/HELIX_OPEN_TRANSITION_INVALID/);
  assert.match(reviewed,/HELIX_CLOSE_TRANSITION_INVALID/);
  assert.doesNotMatch(reviewed,/cron\.schedule/);
});
