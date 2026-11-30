import test from "node:test";
import assert from "node:assert/strict";
import {reviewPersonalRiskBudget} from "../src/domain/veto-pcc-risk-budget.ts";
const base={equity:10000,dayStart:10200,peak:11000,reservedRisk:50,grossNotional:3000,symbolNotional:1000,positionLimitPct:1,dailyLimitPct:5,drawdownLimitPct:15,concentrationLimitPct:50,grossLimitMultiple:1,side:"LONG",entry:100,stop:95,notional:1000,costPct:0};
test("all five limits, unrounded stop risk and conservative ceiling",()=>{
 const r=reviewPersonalRiskBudget(base);assert.equal(r.state,"MODEL_REVIEW_ONLY");assert.equal(r.proposedLoss,50);assert.equal(r.ceiling,2000);assert.equal(r.remainingDaily,260);assert.equal(r.verifiedAccount,false);assert.equal(r.authorizesTrade,false);
 assert.equal(reviewPersonalRiskBudget({...base,notional:2000.01}).state,"LIMIT_EXCEEDED");
});
test("daily and drawdown reserve included, exhausted budget yields zero ceiling",()=>{
 const r=reviewPersonalRiskBudget({...base,dailyLimitPct:2});assert.equal(r.ceiling,0);assert.equal(r.checks.find(c=>c.key==="daily").exceeded,true);
 const d=reviewPersonalRiskBudget({...base,drawdownLimitPct:9});assert.equal(d.ceiling,0);
});
test("concentration and gross caps apply without netting",()=>{
 const r=reviewPersonalRiskBudget({...base,concentrationLimitPct:15,grossLimitMultiple:.35});
 assert.equal(r.ceiling,500);assert.equal(r.checks.find(c=>c.key==="concentration").exceeded,true);assert.equal(r.checks.find(c=>c.key==="gross").exceeded,true);
});
test("invalid or incomplete assumptions withheld",()=>{
 for(const x of [{...base,costPct:undefined},{...base,peak:10000},{...base,symbolNotional:4000},{...base,stop:101},{...base,reservedRisk:-1}])assert.equal(reviewPersonalRiskBudget(x),null);
});
