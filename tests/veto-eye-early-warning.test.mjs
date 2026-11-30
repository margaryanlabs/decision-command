import test from "node:test";
import assert from "node:assert/strict";
import {buildEyeEarlyWarning} from "../src/domain/eye-early-warning.ts";
import {createEyeEventCaptureBuffer} from "../src/domain/eye-event-capture.server.ts";
const t=1800000000000;
const quake={id:"usgs:abc",source:"USGS",title:"Earthquake",category:"earthquake",observedAt:t-1000,latitude:40,longitude:30,magnitude:5,sourceUrl:"https://earthquake.usgs.gov/earthquakes/eventpage/abc"};
const snap=(at,events,usgs="ready")=>({events,feeds:[{source:"NASA EONET",state:"ready",fetchedAt:at,count:0},{source:"USGS",state:usgs,fetchedAt:usgs==="ready"?at:null,count:events.length}]});
const cap=(at,events,usgs)=>({capturedAt:at,snapshot:snap(at,events,usgs)});
test("first snapshot is baseline, not a batch of warnings",()=>{
 assert.equal(buildEyeEarlyWarning([cap(t,[quake])],t).state,"NO_COMPARABLE_SOURCE");
 assert.deepEqual(buildEyeEarlyWarning([cap(t,[quake])],t).items,[]);
});
test("new feed record is not evidence of new occurrence or market impact",()=>{
 const r=buildEyeEarlyWarning([cap(t,[]),cap(t+1,[quake])],t+1);
 assert.equal(r.state,"OBSERVED");assert.equal(r.items[0].kind,"NEW_TO_FEED");
 assert.equal(r.predictiveEvidence,false);assert.equal(r.marketImpactVerified,false);
});
test("return after disappearance is not new; disappearance never warns",()=>{
 const captures=[cap(t,[quake]),cap(t+1,[]),cap(t+2,[quake])];
 assert.deepEqual(buildEyeEarlyWarning(captures,t+1).items,[]);
 assert.equal(buildEyeEarlyWarning(captures,t+2).items[0].kind,"RETURNED_TO_FEED");
});
test("changed observation has revision evidence; metadata-only update is silent",()=>{
 const captures=[cap(t,[quake]),cap(t+1,[{...quake,magnitude:6}]),cap(t+2,[{...quake,magnitude:6,providerUpdatedAt:t+2}])];
 assert.equal(buildEyeEarlyWarning(captures,t+1).items[0].revision.changes[0].field,"magnitude");
 assert.deepEqual(buildEyeEarlyWarning(captures,t+2).items,[]);
});
test("source failure and long gaps prevent source comparison",()=>{
 const r=buildEyeEarlyWarning([cap(t,[],"error"),cap(t+1,[quake])],t+1);
 assert.deepEqual(r.comparableSources,["NASA EONET"]);assert.deepEqual(r.items,[]);
 assert.equal(buildEyeEarlyWarning([cap(t,[]),cap(t+900001,[quake])],t+900001).state,"NO_COMPARABLE_SOURCE");
});
test("stale latest data and future captures do not emit warnings",()=>{
 assert.equal(buildEyeEarlyWarning([cap(t,[]),cap(t+1,[quake])],t+900002).state,"STALE");
 assert.equal(buildEyeEarlyWarning([cap(t+1,[quake])],t).state,"NO_CAPTURE");
});
test("existing server buffer exposes change detection without new collectors",()=>{
 const b=createEyeEventCaptureBuffer();b.record(snap(t,[]),t);b.record(snap(t+1,[quake]),t+1);
 assert.equal(b.warning(t+1).items[0].kind,"NEW_TO_FEED");
});

test("rejected collection interrupts warning comparisons without becoming a snapshot",()=>{
 const b=createEyeEventCaptureBuffer();
 assert.equal(b.record(snap(t,[]),t),true);
 assert.equal(b.noteRejectedCapture(t+1),true);
 assert.equal(b.read(t+1).captures,1);
 assert.equal(b.record(snap(t+2,[quake]),t+2),true);
 assert.equal(b.warning(t+2).state,"NO_COMPARABLE_SOURCE");
 assert.deepEqual(b.warning(t+2).items,[]);
 assert.equal(b.record(snap(t+3,[{...quake,magnitude:6}]),t+3),true);
 assert.equal(b.warning(t+3).items[0].kind,"OBSERVATION_CHANGED");
 assert.equal(b.warning(t+2).state,"NO_COMPARABLE_SOURCE");
});
test("failed latest collection suppresses old warnings, but does not rewrite prior cutoff",()=>{
 const b=createEyeEventCaptureBuffer();
 b.record(snap(t,[]),t);b.record(snap(t+1,[quake]),t+1);
 assert.equal(b.warning(t+1).items[0].kind,"NEW_TO_FEED");
 assert.equal(b.noteRejectedCapture(t+2),true);
 assert.equal(b.warning(t+2).state,"NO_COMPARABLE_SOURCE");
 assert.deepEqual(b.warning(t+2).items,[]);
 assert.equal(b.warning(t+1).items[0].kind,"NEW_TO_FEED");
 assert.equal(b.noteRejectedCapture(t+2),false);
});
