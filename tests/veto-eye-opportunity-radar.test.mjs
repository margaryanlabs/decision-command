import test from "node:test";
import assert from "node:assert/strict";
import {buildEyeOpportunityRadar as run} from "../src/domain/eye-opportunity-radar.ts";
const now=1800000000000,sourceAt=now-7200000,url="https://example.com/notice";
const p={eventId:"source-1",eventNodeId:"event:"+url,topicId:"topic:MACRO",channelId:"channel:MONETARY_CONDITIONS",selectedAssetId:"asset:BTC",topic:"MACRO",sourceAt,sourceTimeBasis:"PUBLISHER_PUBLISHED",explicitSelectedMention:true,mentionedAssets:["BTC"],window15mPct:null,window60mPct:null};
const nodes=[{id:p.eventNodeId,kind:"EVENT",sourceId:p.eventId,sourceUrl:url,sourceAt,sourceTimeBasis:p.sourceTimeBasis,sourceAdapterId:"BBC_BUSINESS",ingestedAt:now-60000},{id:p.topicId,kind:"TOPIC"},{id:p.channelId,kind:"CHANNEL",label:"Monetary conditions"},{id:p.selectedAssetId,kind:"ASSET"}];
const edges=[{from:p.eventNodeId,to:p.topicId,kind:"HEURISTIC_CLASSIFICATION",status:"CLASSIFICATION",evidenceId:p.eventId,sourceUrl:url},{from:p.topicId,to:p.channelId,kind:"POTENTIAL_TRANSMISSION",status:"HYPOTHESIS"},{from:p.channelId,to:p.selectedAssetId,kind:"HYPOTHETICAL_EXPOSURE",status:"HYPOTHESIS"},{from:p.eventNodeId,to:p.selectedAssetId,kind:"LITERAL_SOURCE_MENTION",status:"SOURCE_TEXT",evidenceId:p.eventId,sourceUrl:url}];
const g={state:"SOURCE_BACKED",newsAsOf:now-60000,marketAsOf:null,selectedSymbol:"BTC",paths:[p],nodes,edges};
test("verified graph mention yields only a research candidate",()=>{
 const r=run(g,now);assert.equal(r.eligibleCount,1);const c=r.candidates[0];
 assert.equal(c.reason,"SOURCE_MENTION");assert.equal(c.decision,"WAIT");assert.equal(c.expectedReturn,null);assert.equal(c.probability,null);assert.equal(c.authorizesTrade,false);
});
test("bare macro association and unbound mention do not pass",()=>{
 assert.equal(run({...g,edges:edges.slice(0,3)},now).eligibleCount,0);
 assert.equal(run({...g,edges:[...edges.slice(0,3),{...edges[3],evidenceId:"other"}]},now).eligibleCount,0);
});
test("legacy source without receipt lineage does not pass",()=>{
 assert.equal(run({...g,nodes:[{...nodes[0],ingestedAt:undefined},...nodes.slice(1)]},now).eligibleCount,0);
});
test("expired or future snapshot fails closed",()=>{
 assert.equal(run(g,now+900000).state,"NO_CURRENT_SOURCES");
 assert.equal(run({...g,newsAsOf:now+1},now).state,"NO_CURRENT_SOURCES");
});
test("measured completed horizon can enter research without direct mention",()=>{
 const path={...p,explicitSelectedMention:false,window15mPct:-2};
 const measurement={from:p.eventNodeId,to:p.selectedAssetId,kind:"EVENT_WINDOW_OBSERVATION",status:"MEASUREMENT",measure:-2,windowMinutes:15,evidenceId:p.eventId,sourceUrl:url,observedAt:now};
 const graph={...g,paths:[path],edges:[...edges.slice(0,3),measurement]};
 assert.equal(run(graph,now).candidates[0].reason,"OBSERVED_RETURN");
 assert.equal(run({...graph,edges:[...edges.slice(0,3),{...measurement,observedAt:sourceAt+1}]},now).eligibleCount,0);
});
test("duplicate publication paths and invalid bounds rejected",()=>{
 assert.equal(run({...g,paths:[p,p]},now).eligibleCount,0);
 assert.equal(run(g,now,0),null);
});
