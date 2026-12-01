import test from "node:test";
import assert from "node:assert/strict";
import {buildFinancialWorld} from "../src/domain/veto-financial-world.ts";
const cutoffMs=Date.parse("2026-12-01T12:00:00Z"),observedMs=cutoffMs-3600000,availableMs=cutoffMs-1000;
const context=(id="equity:XNAS:NVDA",symbol="NVDA",evidenceId="a".repeat(64))=>({version:"financial-context-v1",cutoffMs,authorizesTrade:false,dataState:"OBSERVED",
 instrument:{id,symbol,kind:"equity",currency:"USD",venue:"Nasdaq"},observation:{instrumentId:id,source:"FIXTURE",evidenceId,observedMs,availableMs,interval:"1h",observationKind:"CLOSED_BAR"}});
const url="https://example.org/report",eventId="event:"+url;
const event={id:eventId,kind:"EVENT",label:"Untrusted headline",sourceId:"news-1",sourceAdapterId:"publisher",sourceUrl:url,sourceAt:observedMs,ingestedAt:availableMs,sourceTimeBasis:"PUBLISHER_PUBLISHED"};
const mention={id:"mention",from:eventId,to:"asset:NVDA",kind:"LITERAL_SOURCE_MENTION",status:"SOURCE_TEXT",evidenceId:"news-1",sourceUrl:url};
const eye={newsAsOf:cutoffMs,nodes:[event,{id:"asset:NVDA",kind:"ASSET",label:"NVDA"}],edges:[mention,{...mention,id:"causal",kind:"HYPOTHETICAL_EXPOSURE",status:"HYPOTHESIS"},{...mention,id:"correlation",kind:"MEASURED_RETURN_CORRELATION",status:"MEASUREMENT"}]};
test("public world reuses canonical contexts and literal publication mentions only",()=>{
 const w=buildFinancialWorld(cutoffMs,[context()],eye);
 assert.equal(w.state,"READY");assert.equal(w.instruments.length,1);assert.equal(w.publications.length,1);assert.equal(w.mentions.length,1);
 assert.equal(w.mentions[0].instrumentId,"equity:XNAS:NVDA");assert.equal(w.mentions[0].relation,"LITERAL_SOURCE_MENTION");
 assert.equal(Object.hasOwn(w.publications[0],"label"),false);assert.equal(w.causalAttribution,false);assert.equal(w.authorizesTrade,false);
});
test("dedup identical context, reject conflicting instrument and cross-instrument receipt identities",()=>{
 assert.equal(buildFinancialWorld(cutoffMs,[context(),context()],null).instruments.length,1);
 const a=context(),b={...a,observation:{...a.observation,source:"OTHER"}};
 assert.equal(buildFinancialWorld(cutoffMs,[a,b],null).rejectedContexts,2);
 const c=context("equity:XNAS:MSFT","MSFT");
 const w=buildFinancialWorld(cutoffMs,[a,c],null);assert.equal(w.instruments.length,0);assert.equal(w.rejectedContexts,2);
});
test("no ambiguous ticker-to-instrument mapping or publication without capture clock",()=>{
 const other=context("equity:XNYS:NVDA","NVDA","b".repeat(64));
 const w=buildFinancialWorld(cutoffMs,[context(),other],eye);assert.equal(w.mentions.length,0);assert.equal(w.ambiguousMentions,1);
 for(const n of [{...event,ingestedAt:undefined},{...event,ingestedAt:cutoffMs+1},{...event,sourceAt:cutoffMs+1},{...event,sourceUrl:"http://example.org/report"}]){
  const r=buildFinancialWorld(cutoffMs,[context()],{...eye,nodes:[n,eye.nodes[1]]});assert.equal(r.publications.length,0);assert.equal(r.mentions.length,0);
 }
});
test("reject mismatched cutoffs and preserve unavailable or stale status without promotion",()=>{
 const a=context(),bad={...a,observation:{...a.observation,availableMs:cutoffMs+1}};
 assert.equal(buildFinancialWorld(cutoffMs,[bad],null).rejectedContexts,1);
 assert.equal(buildFinancialWorld(cutoffMs,[{...a,cutoffMs:cutoffMs-1}],null).state,"UNAVAILABLE");
 const stale={...a,dataState:"STALE"},missing={...context("equity:XNAS:MSFT","MSFT","b".repeat(64)),dataState:"UNAVAILABLE",observation:null};
 const w=buildFinancialWorld(cutoffMs,[stale,missing],null);assert.equal(w.state,"UNAVAILABLE");
 assert.equal(w.instruments.find(i=>i.symbol==="NVDA").state,"STALE");assert.equal(w.instruments.find(i=>i.symbol==="MSFT").observation,null);
});

test("source time basis is preserved, invalid graph cutoff is not ready",()=>{
 const w=buildFinancialWorld(cutoffMs,[context()],{...eye,nodes:[{...event,sourceTimeBasis:"INDEX_FIRST_SEEN"},eye.nodes[1]]});
 assert.equal(w.publications[0].timeBasis,"INDEX_FIRST_SEEN");assert.equal(w.publications[0].sourceTimeMs,observedMs);
 assert.equal(w.mentions[0].mapping,"UNIQUE_IN_PROVIDED_CONTEXTS");
 assert.equal(buildFinancialWorld(cutoffMs,[context()],{...eye,newsAsOf:cutoffMs+1}).state,"PARTIAL");
});
