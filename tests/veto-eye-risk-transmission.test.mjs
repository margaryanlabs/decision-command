import test from "node:test";
import assert from "node:assert/strict";
import {buildEyeRiskTransmission as run} from "../src/domain/eye-risk-transmission.ts";
const now=1800000000000,sourceAt=now-7200000;
const path={eventId:"source-1",eventNodeId:"event:https://example.com/notice",topicId:"topic:MACRO",channelId:"channel:MONETARY_CONDITIONS",selectedAssetId:"asset:BTC",topic:"MACRO",sourceAt,sourceTimeBasis:"PUBLISHER_PUBLISHED",explicitSelectedMention:false,mentionedAssets:[],window15mPct:null,window60mPct:null};
const url="https://example.com/notice";
const nodes=[{id:path.eventNodeId,kind:"EVENT",sourceId:path.eventId,sourceUrl:url,sourceAt,sourceTimeBasis:path.sourceTimeBasis},{id:path.topicId,kind:"TOPIC"},{id:path.channelId,kind:"CHANNEL",label:"Monetary conditions"},{id:path.selectedAssetId,kind:"ASSET"}];
const edges=[{from:path.eventNodeId,to:path.topicId,kind:"HEURISTIC_CLASSIFICATION",status:"CLASSIFICATION",evidenceId:path.eventId,sourceUrl:url},{from:path.topicId,to:path.channelId,kind:"POTENTIAL_TRANSMISSION",status:"HYPOTHESIS"},{from:path.channelId,to:path.selectedAssetId,kind:"HYPOTHETICAL_EXPOSURE",status:"HYPOTHESIS"}];
const graph={state:"SOURCE_BACKED",newsAsOf:now-60000,marketAsOf:null,selectedSymbol:"BTC",paths:[path],nodes,edges};
test("existing graph chain produces research requirements, never a trade or causal claim",()=>{
 const r=run(graph,path,now);assert.ok(r);assert.equal(r.channel,path.channelId);assert.match(r.requiredEvidence.en,/policy release/);
 assert.equal(r.decision,"WAIT");assert.equal(r.transmissionVerified,false);assert.equal(r.countryExposureVerified,false);assert.equal(r.sectorExposureVerified,false);assert.deepEqual(r.observedReturns,[]);
});
test("classification must be bound to original publication",()=>{
 for(const e of [{...edges[0],evidenceId:"other"},{...edges[0],sourceUrl:"https://other.com/"}])assert.equal(run({...graph,edges:[e,...edges.slice(1)]},path,now),null);
 assert.equal(run({...graph,edges:edges.slice(1)},path,now),null);
});
test("duplicate edges, orphan or duplicate nodes and mismatched topic rejected",()=>{
 assert.equal(run({...graph,edges:[...edges,edges[1]]},path,now),null);
 assert.equal(run({...graph,nodes:nodes.slice(0,3)},path,now),null);
 assert.equal(run({...graph,nodes:[...nodes,nodes[0]]},path,now),null);
 const p={...path,topic:"ENERGY"};assert.equal(run({...graph,paths:[p]},p,now),null);
});
test("observed return must have its own completed horizon and correct source",()=>{
 const p={...path,window15mPct:2};
 const e={from:p.eventNodeId,to:p.selectedAssetId,kind:"EVENT_WINDOW_OBSERVATION",status:"MEASUREMENT",measure:2,windowMinutes:15,evidenceId:p.eventId,sourceUrl:url,observedAt:now};
 const build=edge=>run({...graph,paths:[p],edges:[...edges,edge]},p,now);
 assert.equal(build({...e,observedAt:sourceAt+60000}),null);assert.equal(build({...e,observedAt:now+1}),null);
 assert.equal(build({...e,evidenceId:"other"}),null);
 assert.deepEqual(build(e).observedReturns,[{minutes:15,returnPct:2,observedAt:now}]);
});
test("expired source does not become a live warning",()=>{
 const r=run(graph,path,now+15*60000);assert.equal(r.state,"EXPIRED");assert.equal(r.authorizesTrade,false);
});
test("correlation edge does not create a risk transmission estimate",()=>{
 const r=run({...graph,edges:[...edges,{from:"asset:BTC",to:"asset:ETH",kind:"MEASURED_RETURN_CORRELATION",status:"MEASUREMENT",measure:.99}]},path,now);
 assert.equal(r.transmissionVerified,false);assert.deepEqual(r.observedReturns,[]);
});


const withLabel=label=>({...graph,nodes:[{...nodes[0],label},...nodes.slice(1)]});
test("Country mentions come from admitted headline text, not inferred exposure",()=>{
 const r=run(withLabel("United States and China discuss policy; в Японии пересмотрены ставки"),path,now);
 assert.deepEqual(r.countryMentions.map(x=>x.id),["US","CN","JP"]);
 assert.equal(r.countryExposureVerified,false);
 assert.equal(r.sectorExposureVerified,false);
 assert.equal(r.transmissionVerified,false);
 assert.equal(r.authorizesTrade,false);
});
test("Ambiguous abbreviations and substrings are not country mentions",()=>{
 const r=run(withLabel("US dollar helps us; chinaware and Indianapolis; СУССША"),path,now);
 assert.deepEqual(r.countryMentions,[]);
});
test("Research targets are channel-bound, never measured exposures, and expire with the source",()=>{
 const r=run(withLabel("Germany considers interest rate outlook"),path,now);
 assert.deepEqual(r.researchTargets.map(x=>x.id),["RATES","FX","BANKS"]);
 assert.deepEqual(r.observedReturns,[]);
 const expired=run(withLabel("Germany considers interest rate outlook"),path,now+15*60000);
 assert.deepEqual(expired.countryMentions,[]);
 assert.deepEqual(expired.researchTargets,[]);
 assert.equal(expired.decision,"WAIT");
});
