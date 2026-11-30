import test from "node:test";
import assert from "node:assert/strict";
import {buildEyeScenarioResearch} from "../src/domain/eye-scenario-intelligence.ts";

const now=Date.parse("2026-11-30T10:00:00Z");
const path={eventId:"source-1",eventNodeId:"event:https://example.com/notice",topicId:"topic:MACRO",channelId:"channel:MONETARY_CONDITIONS",selectedAssetId:"asset:BTC",topic:"MACRO",sourceAt:now-120000,sourceTimeBasis:"PUBLISHER_PUBLISHED",explicitSelectedMention:false,mentionedAssets:[],window15mPct:null,window60mPct:null};
const graph={state:"SOURCE_BACKED",newsAsOf:now-60000,marketAsOf:null,selectedSymbol:"BTC",paths:[path],nodes:[{id:path.eventNodeId,kind:"EVENT",sourceId:path.eventId,sourceUrl:"https://example.com/notice",sourceAt:path.sourceAt,sourceTimeBasis:path.sourceTimeBasis},{id:path.channelId,kind:"CHANNEL",label:"Monetary conditions"}],edges:[{from:path.topicId,to:path.channelId,kind:"POTENTIAL_TRANSMISSION",status:"HYPOTHESIS"},{from:path.channelId,to:path.selectedAssetId,kind:"HYPOTHETICAL_EXPOSURE",status:"HYPOTHESIS"}]};
test("Scenario research uses actual graph lineage and never forecasts or authorizes trades",()=>{
 const s=buildEyeScenarioResearch(graph,path,now);
 assert.ok(s);assert.equal(s.state,"OPEN_RESEARCH");assert.equal(s.symbol,"BTC");assert.equal(s.decision,"WAIT");assert.equal(s.authorizesTrade,false);assert.equal(s.probability,null);
 assert.equal(s.sourceUrl,"https://example.com/notice");assert.equal(s.reviewUntil,graph.newsAsOf+15*60000);
 assert.equal(s.alternatives.length,3);assert.equal(s.confirmation.length,3);assert.equal(s.invalidation.length,3);
 assert.ok(s.missingEvidence.includes("COMPARISON_BASELINE"));
});
test("Expiry is the source-review deadline, not a trade expiry",()=>{
 const s=buildEyeScenarioResearch(graph,path,graph.newsAsOf+15*60000);
 assert.equal(s.state,"EXPIRED");assert.equal(s.decision,"WAIT");
});
test("No source, unknown clock, wrong instrument or missing hypothesis edge fails closed",()=>{
 assert.equal(buildEyeScenarioResearch({...graph,state:"NO_SOURCES"},path,now),null);
 assert.equal(buildEyeScenarioResearch({...graph,selectedSymbol:"ETH"},path,now),null);
 assert.equal(buildEyeScenarioResearch({...graph,edges:[]},path,now),null);
 const unknown={...path,sourceTimeBasis:"UNSPECIFIED"};
 assert.equal(buildEyeScenarioResearch({...graph,paths:[unknown]},unknown,now),null);
 assert.equal(buildEyeScenarioResearch(graph,{...path},now),null);
});
test("Forged measured returns without graph evidence are not accepted",()=>{
 const p={...path,window15mPct:1.2};
 assert.equal(buildEyeScenarioResearch({...graph,paths:[p]},p,now),null);
 const verified={...graph,paths:[p],edges:[...graph.edges,{from:p.eventNodeId,to:p.selectedAssetId,kind:"EVENT_WINDOW_OBSERVATION",status:"MEASUREMENT",measure:1.2}]};
 const s=buildEyeScenarioResearch(verified,p,now);
 assert.equal(s.observations.window15mPct,1.2);
 assert.equal(s.probability,null);
});
