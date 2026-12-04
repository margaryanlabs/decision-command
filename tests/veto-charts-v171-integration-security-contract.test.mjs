import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const chain=readFileSync("src/components/charts/veto-charts-v140-paper-chain.tsx","utf8");
const cmp=readFileSync("src/components/charts/veto-charts-v171-paper-evidence-compare.tsx","utf8");
const source=readFileSync("src/domain/veto-charts-v171-research-paper-audit.ts","utf8");
const sql=readFileSync("docs/charts-release/sql-proposals/V171_CLIENT_RESEARCH_JOURNAL_REVIEW_ONLY.sql","utf8");
const view=readFileSync("src/components/charts/veto-charts-v171-paper-evidence-compare.css","utf8");

test("V171 only mounts inside authenticated private Paper chain readout",()=>{
 assert.match(chain,/const VetoV171LocalLinkAudit=lazy\(/);
 assert.match(chain,/!publicObserver&&ownerId&&<Suspense/);
 assert.match(chain,/state\.kind==="ready"&&state\.value/);
 assert.match(chain,/chain=\{state\.value\} runId=\{runId\} ownerId=\{ownerId\}/);
});

test("uploaded research JSON stays in the browser and is not posted to Supabase",()=>{
 assert.match(cmp,/MAX_RESEARCH_FILE_BYTES=250_000/);
 assert.match(cmp,/JSON\.parse\(text\)/);
 assert.match(cmp,/auditV171ResearchPaperRelationship\(/);
 assert.match(cmp,/client\.auth\.getUser\(\)/);
 assert.match(cmp,/first\.data\.user\?\.id!==ownerId/);
 assert.match(cmp,/second\.data\.user\?\.id!==ownerId/);
 assert.doesNotMatch(cmp,/(?:client\.rpc|client\.from|fetch\(|XMLHttpRequest|localStorage|sessionStorage|sendBeacon)/);
});

test("no Decision ID, outcome, fill or PnL can be assigned from superficial similarity",()=>{
 assert.match(source,/hasPersistedDecisionPaperLink:false/);
 assert.match(source,/paperExecutionId:null/);
 assert.match(source,/paperOutcomeId:null/);
 assert.match(source,/attributablePaperPnlUsd:null/);
 assert.match(source,/claimedPaperOrderAuthority:false/);
 assert.match(source,/ownerAttestationVerified:false/);
 assert.match(source,/has_chart_scenario_link:false/);
 assert.match(source,/receipt\.input\.instrumentId!=="HYPERLIQUID:PERP:"/);
});

test("SQL research journal is quarantined and owner-scoped, not an active migration",()=>{
 assert.match(sql,/REVIEW-ONLY SQL PROPOSAL\. NEVER AUTO-APPLY/);
 assert.match(sql,/SELECT auth\.uid\(\)/);
 assert.match(sql,/owner_user_id=v_uid/);
 assert.match(sql,/ENABLE ROW LEVEL SECURITY/);
 assert.match(sql,/REVOKE ALL ON TABLE/);
 assert.match(sql,/TO authenticated/);
 assert.match(sql,/CLIENT_SUBMITTED_UNVERIFIED/);
 assert.match(sql,/hasDecisionPaperLink',false/);
 assert.match(sql,/paper_run_id uuid NULL CHECK\(paper_run_id IS NULL\)/);
 assert.match(sql,/attributed_pnl_usd numeric NULL CHECK\(attributed_pnl_usd IS NULL\)/);
 assert.doesNotMatch(sql,/\bGRANT\s+(?:INSERT|UPDATE|DELETE|SELECT)\b/i);
 assert.doesNotMatch(sql,/\bCREATE\s+TRIGGER\b/i);
});

test("proposal does not permit missing JSON claims via SQL three-valued NULL logic",()=>{
 for(const field of ["localSnapshotOnly","persistedToOwnerLedger","authorizesLiveOrder",
   "authorizesPaperOrder","paperRunId","executionId","outcomeId","realizedPnlUsd"]){
   assert.match(sql,new RegExp("p_receipt->'"+field+"' IS DISTINCT FROM"));
 }
});

test("V171 visual integration remains scoped black and charcoal",()=>{
 assert.match(view,/\.v171-proof-compare\{/);
 assert.match(view,/background:#0b0d0e/);
 assert.match(view,/min-height:44px/);
 assert.doesNotMatch(view,/(?:^|\n)\s*(?:body|html|:root)\s*\{/);
});
