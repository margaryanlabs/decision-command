import assert from "node:assert/strict";
import test from "node:test";
import {founderAllowed,proScenario,budgetView} from "../src/domain/veto-uhi-founder.ts";
const id="11111111-1111-4111-8111-111111111111";
const b={enabled:true,funded:50000000,held:2000000,spent:10000000,protectedReserve:15000000,welcomeCap:20000000,welcomeCommitted:1000000,heldCheck:2000000,spentCheck:10000000,uncertain:1};
test("founder allowlist is exact and fail closed",()=>{
 assert.equal(founderAllowed(id,""),false);assert.equal(founderAllowed(id,id),true);assert.equal(founderAllowed(id,"x"+id),false);assert.equal(founderAllowed("bad","bad"),false);
});
test("300 and 400 PRO customers are forecasts at approved assumptions",()=>{
 assert.equal(proScenario(300).revenue,14700000000);assert.equal(proScenario(400).revenue,19600000000);assert.equal(proScenario(1).contribution,35985000);assert.equal(proScenario(0).margin,null);
});
test("invalid forecast counts fail",()=>{for(const n of [-1,1.2,10001,NaN])assert.throws(()=>proScenario(n));});
test("budget separates holds, spend, protected reserve and welcome allocation",()=>{
 const v=budgetView(b);assert.equal(v.remaining,38000000);assert.equal(v.unprotected,23000000);assert.equal(v.welcomeRemaining,19000000);assert.equal(v.alert,"NORMAL");
});
test("missing or inconsistent receipts never become zero spend",()=>{
 for(const x of [null,{}, {...b,spentCheck:0},{...b,heldCheck:0},{...b,funded:"50000000"},{...b,actor:id}])assert.equal(budgetView(x),null);
});
test("alert boundaries and actual overrun are explicit",()=>{
 for(const [spent,alert] of [[23000000,"WATCH"],[33000000,"LOW"],[43000000,"CRITICAL"]])assert.equal(budgetView({...b,spent,spentCheck:spent}).alert,alert);
 const v=budgetView({...b,enabled:false,spent:51000000,spentCheck:51000000});assert.equal(v.overrun,3000000);assert.equal(v.remaining,0);
});
