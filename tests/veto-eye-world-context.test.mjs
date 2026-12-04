import test from "node:test";
import assert from "node:assert/strict";
import {projectEyeWorld} from "../src/domain/veto-eye-world-context.ts";
const cutoff=Date.parse("2026-12-01T12:00:00Z"),checked=cutoff-1000,published=checked-60000;
const receipt=id=>({id,status:"READY",startedAt:checked-2000,checkedAt:checked,acceptedCount:1,licensing:"REVIEW_REQUIRED"});
const news=(id,sourceAdapterId,title,extra={})=>({id,title,url:"https://example.org/"+id,source:"fixture",publishedAt:published,timestampBasis:"PUBLISHER_PUBLISHED",ingestedAt:checked,sourceAdapterId,topic:"MACRO",assets:["BTC"],language:"English",...extra});
const ctx={asOf:checked,sourceReceipts:[receipt("FEDERAL_RESERVE"),receipt("COINDESK"),receipt("GDELT")],news:[news("official","FEDERAL_RESERVE","Federal Reserve publishes Bitcoin market research"),news("publisher","COINDESK","Bitcoin rises"),news("index","GDELT","Bitcoin index",{timestampBasis:"INDEX_FIRST_SEEN"})],social:[{text:"private fixture text"}],sentiment:null,sources:{news:"READY",social:"READY",sentiment:"UNAVAILABLE",x:"NOT_CONNECTED"}};
test("official receipts enter existing graph without publisher prose or market data",()=>{
 const r=projectEyeWorld("BTCUSDT",ctx,cutoff);
 assert.equal(r.state,"SOURCE_BACKED");assert.equal(r.marketState,"NOT_REQUESTED");assert.equal(r.world.state,"PARTIAL");
 assert.equal(r.world.publications.length,1);assert.equal(r.world.publications[0].sourceId,"official");
 assert.equal(r.world.mentions.length,1);assert.equal(r.world.mentions[0].mapping,"UNIQUE_IN_PROVIDED_CONTEXTS");
 assert.equal(r.world.instruments[0].state,"UNAVAILABLE");assert.equal(r.world.instruments[0].observation,null);
 assert.equal(r.authorizesTrade,false);assert.equal(r.causalAttribution,false);
 assert.equal(JSON.stringify(r).includes("Federal Reserve publishes"),false);assert.equal(JSON.stringify(r).includes("private fixture text"),false);
});
test("future, stale, absent or invalid collection ledger cannot yield publications",()=>{
 for(const c of [null,{...ctx,asOf:cutoff+1},{...ctx,asOf:cutoff-16*60000},{...ctx,sourceReceipts:undefined},{...ctx,sourceReceipts:[receipt("FEDERAL_RESERVE"),receipt("FEDERAL_RESERVE")]},{...ctx,news:[news("late","FEDERAL_RESERVE","Federal Reserve Bitcoin",{publishedAt:checked+1})]},{...ctx,news:[news("mismatch","FEDERAL_RESERVE","Federal Reserve Bitcoin",{ingestedAt:checked-1})]}]){
  const r=projectEyeWorld("BTCUSDT",c,cutoff);assert.equal(r.state,"UNAVAILABLE");assert.equal(r.world.publications.length,0);
 }
 assert.throws(()=>projectEyeWorld("BTCUSD",ctx,cutoff),/INVALID_EYE_SCOPE/);
});
