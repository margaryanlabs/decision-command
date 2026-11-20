import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const auto=readFileSync(new URL("../src/components/charts/veto-auto-paper-live.tsx",import.meta.url),"utf8");
const account=readFileSync(new URL("../src/components/charts/veto-charts-paper-pulse.tsx",import.meta.url),"utf8");
const css=readFileSync(new URL("../src/components/charts/veto-charts-v175-paper-valuation.css",import.meta.url),"utf8");
const workflow=readFileSync(new URL("../.github/workflows/veto-charts-release-qa.yml",import.meta.url),"utf8");

test("Paper overlay derives currentness from the strict shared classification",()=>{
 assert.match(auto,/import \{assessVetoPaperValuation\} from "@\/domain\/veto-charts-paper-valuation"/);
 assert.match(auto,/const valuation=assessVetoPaperValuation\(run,valuationNow\)/);
 assert.match(auto,/const alive=valuation\.isCurrent&&!readUnavailable;/);
 assert.doesNotMatch(auto,/const alive=Boolean\(run\?\.status/);
 assert.match(auto,/window\.setInterval\(\(\)=>setValuationNow\(Date\.now\(\)\),10_000\)/);
});
test("halted virtual exposure cannot be marketed as current equity",()=>{
 assert.match(auto,/valuation\.state==="RISK_HALTED_OPEN"/);
 assert.match(auto,/virtual position remains open/);
 assert.match(auto,/no protective close is confirmed/);
 assert.match(auto,/valuation\.hasRecordedMark\?fmt\(run\.equity\)/);
 assert.match(auto,/LAST PAPER MARK · NOT LIVE/);
 assert.match(auto,/Last mark/);
});
test("owner dashboard calls stale valuations historical and shows timestamp",()=>{
 assert.match(account,/LAST RECORDED PAPER EQUITY/);
 assert.match(account,/историческая оценка/);
 assert.match(account,/data-v175-paper-snapshot="historical"/);
 assert.match(account,/timeZone:"UTC"/);
});
test("a recent exact-slot BUY/HALT contradiction must be shown as unverified",()=>{
 assert.match(auto,/recentPaperLedgerMismatch/);
 assert.match(auto,/const tick=run\.ticks\.find\(t=>t\.slot===f\.slot\)/);
 assert.match(auto,/tick\.decision!==f\.action/);
 assert.match(auto,/data-v175-ledger-mismatch="true"/);
 assert.match(auto,/Paper ledger inconsistency/);
 assert.match(auto,/not a verified Decision/);
});
test("notice styles are narrowly scoped to the real Paper overlay",()=>{
 assert.match(css,/\.v74-at-overlay \.v175-paper-valuation-notice/);
 assert.doesNotMatch(css,/\.v75-at-overlay/);
 assert.doesNotMatch(css,/^\s*body\s*\{/m);
});
test("release workflow includes Paper freshness regressions",()=>{
 assert.match(workflow,/tests\/veto-charts-paper-valuation-freshness\.test\.mjs/);
 assert.match(workflow,/tests\/veto-charts-v175-paper-ui-contract\.test\.mjs/);
});
