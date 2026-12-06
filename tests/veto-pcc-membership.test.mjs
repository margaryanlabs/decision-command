import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {CHARTS_PLANS,canPurchaseChartsPlan} from "../src/domain/veto-charts-commerce.ts";
import {readVerifiedChartsBillingSnapshot} from "../src/domain/veto-charts-billing-readout.ts";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("release catalogue holds Research and HELIX without changing commercial prices",()=>{
 assert.deepEqual(["FREE","PLUS","PRO","RESEARCH","HELIX"].map(p=>CHARTS_PLANS[p].monthlyUsd),[0,19,49,199,149]);
 assert.equal(canPurchaseChartsPlan("RESEARCH",true),false);
 assert.equal(canPurchaseChartsPlan("HELIX",true),false);
 assert.equal(canPurchaseChartsPlan("PRO",true),true);
 const server=read("src/lib/veto-charts-billing.server.ts");
 assert.match(server,/if\(CHARTS_PLANS.HELIX.available&&\(plan===undefined/);
 assert.match(server,/if\(!CHARTS_PLANS.HELIX.available\|\|!chartsBillingEnabled/);
 assert.match(server,/if\(input.plan==="HELIX"&&!CHARTS_PLANS.HELIX.available\)throw Error/);
 const reconciliation=server.slice(server.indexOf("async function reconcileVerifiedReceipt"));
 assert.doesNotMatch(reconciliation,/CHARTS_PLANS.HELIX.available/);
});
test("readout rejects revoked, inconsistent, reversed paid terms but preserves a valid HELIX",()=>{
 const paid={ok:true,ready:true,recurring:false,paymentsReady:false,tier:"PRO",active:true,
 membership:{tier:"HELIX",cycle:"monthly",status:"active",activeFrom:"2026-11-01T00:00:00Z",activeUntil:"2026-12-01T00:00:00Z",cancelAtPeriodEnd:false},orders:[],notifications:[]};
 const now=Date.parse("2026-11-15T00:00:00Z");
 assert.ok(readVerifiedChartsBillingSnapshot(paid,now));
 assert.equal(readVerifiedChartsBillingSnapshot(paid,Date.parse(paid.membership.activeUntil)),null);
 for(const changes of [{status:"revoked"},{cancelAtPeriodEnd:true},{activeUntil:"2026-10-01T00:00:00Z"}])
 assert.equal(readVerifiedChartsBillingSnapshot({...paid,membership:{...paid.membership,...changes}},now),null);
 assert.ok(readVerifiedChartsBillingSnapshot({...paid,membership:{...paid.membership,status:"cancel_at_period_end",cancelAtPeriodEnd:true}},now));
});
test("dashboard discards stale owner response, fallback does not imply Free membership",()=>{
 const dash=read("src/components/charts/veto-charts-billing-dashboard.tsx");
 assert.match(dash,/before.data.user\?\.id!==userId/);
 assert.match(dash,/after.data.user\?\.id!==userId/);
 assert.match(dash,/generation.current\+\+;setSnapshot\(null\)/);
 assert.match(read("src/components/charts/veto-charts-account.tsx"),/plan=\{member\?\.membershipVerified\?member.plan:null\}/);
});
