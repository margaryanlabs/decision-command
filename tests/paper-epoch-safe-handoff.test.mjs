import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const migration=readFileSync(new URL("../supabase/migrations/20261016172000_paper_epoch_safe_handoff.sql",import.meta.url),"utf8");
const retirement=readFileSync(new URL("../supabase/migrations/20261016174500_paper_binding_disable_on_reset.sql",import.meta.url),"utf8");

test("handoff requires old reset and new active same owner, no silent epoch selection",()=>{
 assert.match(migration,/b\.paper_portfolio_id is distinct from p_expected_previous/);
 assert.match(migration,/new_p\.owner_user_id is distinct from p_owner/);
 assert.match(migration,/old_p\.status<>'RESET'/);
 assert.match(migration,/new_p\.status<>'ACTIVE'/);
 assert.match(migration,/PAPER_EPOCH_STATES_CHANGED/);
 assert.match(migration,/PAPER_EPOCH_OWNER_MISMATCH/);
 assert.doesNotMatch(migration,/order by created_at desc limit 1/i);
});
test("operator handoff is dry-run by default and disables binding even after an enabled legacy epoch",()=>{
 assert.match(migration,/p_commit boolean default false/);
 assert.match(migration,/if p_commit then/);
 assert.match(migration,/update veto\.paper_autonomy_binding\s+set paper_portfolio_id=p_expected_active,\s+enabled=false/);
 assert.match(migration,/'new_binding_enabled',false/);
 assert.match(migration,/'requires_explicit_paper_activation',true/);
 assert.match(migration,/for update/);
});
test("no unreconciled paper intent, simulated positions or dirty new paper risk epoch",()=>{
 assert.match(migration,/veto\.paper_execution_intents i/);
 assert.match(migration,/veto\.paper_portfolio_positions p/);
 assert.match(migration,/veto\.paper_portfolio_risk_state r/);
 assert.match(migration,/new_p\.cash_usd is distinct from new_p\.starting_equity_usd/);
 assert.match(migration,/PAPER_EPOCH_NOT_CLEAN/);
 assert.doesNotMatch(migration,/update veto\.paper_portfolios/);
 assert.doesNotMatch(migration,/delete from veto\./);
});
test("no browser, API or worker execution permission and audit always has resulting_enabled=false",()=>{
 assert.match(migration,/security definer/);
 assert.match(migration,/set search_path=''/);
 assert.match(migration,/revoke all on function veto\.paper_autonomy_prepare_epoch_handoff/);
 assert.match(migration,/from public,anon,authenticated,service_role/);
 assert.match(migration,/resulting_enabled boolean not null check \(resulting_enabled=false\)/);
 assert.match(migration,/alter table veto\.paper_autonomy_epoch_handoff_audit enable row level security/);
 assert.match(migration,/constraint handoff_only_once unique/);
 assert.match(migration,/'grants_live_execution_authority',false/);
 assert.match(migration,/'grants_execution_authority',false/);
});

test("paper epoch reset/archival retires previous binding BEFORE state change",()=>{
  assert.match(retirement,/before update of status on veto\.paper_portfolios/);
  assert.match(retirement,/old\.status='ACTIVE'/);
  assert.match(retirement,/new\.status in \('RESET','ARCHIVED'\)/);
  assert.match(retirement,/set enabled=false/);
  assert.match(retirement,/b\.paper_portfolio_id=old\.paper_portfolio_id/);
  assert.match(retirement,/b\.owner_user_id=old\.owner_user_id/);
  assert.match(retirement,/b\.enabled=true/);
  assert.match(retirement,/set search_path=''/);
  assert.match(retirement,/from public,anon,authenticated,service_role/);
  assert.doesNotMatch(retirement,/enabled=true\s*,/);
  assert.doesNotMatch(retirement,/insert into veto\.paper_autonomy_binding/);
  assert.doesNotMatch(retirement,/update veto\.paper_portfolios/);
});
