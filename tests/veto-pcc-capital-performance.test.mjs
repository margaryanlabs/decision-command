import test from "node:test";
import assert from "node:assert/strict";
import {observedPaperWindow} from "../src/domain/chart-paper-portfolio.ts";
import {readFileSync} from "node:fs";
test("observed paper window: ordered bounded marks, gaps preserved",()=>{
 const h=[{slot:1,equity:100},{slot:2,equity:120},{slot:10,equity:90},{slot:11,equity:105}];
 assert.deepEqual(observedPaperWindow(h),{change:5,changePct:5,maxDrawdown:25});
 assert.equal(observedPaperWindow(h.slice(0,1)),null);
 assert.equal(observedPaperWindow([...h,h[0]]),null);
 assert.equal(observedPaperWindow([{slot:1,equity:0},{slot:2,equity:0}]),null);
 assert.equal(observedPaperWindow([{slot:1,equity:0},{slot:2,equity:10}]).changePct,null);
 assert.equal(observedPaperWindow([{slot:1,equity:100},{slot:2,equity:-1}]),null);
});
test("private paper ledger does not turn invalid payload into empty history",()=>{
 const s=readFileSync(new URL("../src/components/charts/veto-charts-v112-trading-lab.tsx",import.meta.url),"utf8");
 assert.match(s,/const mine=parsePrivateJournal\(response.data\)/);
 assert.match(s,/verified.data.user\?\.id!==userId/);
 assert.match(s,/!runs.length&&!error/);
 assert.match(s,/f.pnl_usd===null\?"—"/);
});
