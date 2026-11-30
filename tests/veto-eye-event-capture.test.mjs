import test from "node:test";
import assert from "node:assert/strict";
import {createEyeEventCaptureBuffer} from "../src/domain/eye-event-capture.server.ts";
const t=1800000000000;
const quake={id:"usgs:abc",source:"USGS",title:"Earthquake",category:"earthquake",observedAt:t-1000,latitude:40,longitude:30,magnitude:5,sourceUrl:"https://earthquake.usgs.gov/earthquakes/eventpage/abc"};
const snapshot=(at,events=[quake],usgs="ready",nasa="ready")=>({events,feeds:[{source:"NASA EONET",state:nasa,fetchedAt:nasa==="ready"?at:null,count:0},{source:"USGS",state:usgs,fetchedAt:usgs==="ready"?at:null,count:events.length}]});
test("server capture time binds both ready source receipts; partial failure remains distinct",()=>{
 const b=createEyeEventCaptureBuffer();assert.equal(b.record(snapshot(t,[quake],"ready","error"),t),true);
 assert.equal(b.record(snapshot(t+1000),t+2000),false);
 assert.equal(b.record(snapshot(t+1000,[],"error","error"),t+1000),false);
 assert.equal(b.read(t+2000).captures,1);
});
test("cutoff excludes future versions and their capture timestamps",()=>{
 const b=createEyeEventCaptureBuffer();b.record(snapshot(t),t);b.record(snapshot(t+1000,[{...quake,magnitude:6}]),t+1000);
 assert.equal(b.read(t-1).state,"EMPTY");assert.equal(b.read(t).lastRetainedAt,t);
 assert.equal(b.read(t).history[0].versions.length,1);assert.equal(b.read(t+1000).history[0].versions.length,2);
});
test("retention bounds memory and reports truncated history",()=>{
 const b=createEyeEventCaptureBuffer(2);for(let i=0;i<3;i++)assert.equal(b.record(snapshot(t+i),t+i),true);
 assert.equal(b.read(t).state,"OUTSIDE_RETENTION");assert.equal(b.read(t).history,null);
 assert.equal(b.read(t+2).discardedCaptures,1);assert.equal(b.read(t+2).firstRetainedAt,t+1);
});
test("same or reversed server clock is not an additional capture",()=>{
 const b=createEyeEventCaptureBuffer();assert.equal(b.record(snapshot(t),t),true);
 assert.equal(b.record(snapshot(t),t),false);assert.equal(b.record(snapshot(t-1),t-1),false);
});
test("reject invalid observation, conflicting duplicate and inconsistent receipt count",()=>{
 const b=createEyeEventCaptureBuffer();assert.equal(b.record(snapshot(t,[{...quake,observedAt:t+1}]),t),false);
 assert.equal(b.record(snapshot(t,[quake,{...quake,magnitude:7}]),t),false);
 const s=snapshot(t);s.feeds[1].count=2;assert.equal(b.record(s,t),false);
});
test("caller and reader mutations cannot rewrite captured data; valid empty read is captured",()=>{
 const b=createEyeEventCaptureBuffer();const s=snapshot(t,[{...quake}]);b.record(s,t);s.events[0].magnitude=9;
 const v=b.read(t);v.history[0].versions[0].event.magnitude=8;
 assert.equal(b.read(t).history[0].versions[0].event.magnitude,5);
 assert.equal(b.record(snapshot(t+1,[]),t+1),true);assert.equal(b.read(t+1).captures,2);
});

test("invalid duplicate cannot hide behind an admitted provider ID",()=>{
 const b=createEyeEventCaptureBuffer();
 assert.equal(b.record(snapshot(t,[quake,{...quake,magnitude:NaN}]),t),false);
 assert.equal(b.record(snapshot(t,[quake,{...quake,sourceUrl:"https://example.com/abc"}]),t),false);
 assert.equal(b.read(t).captures,0);
 assert.equal(b.record(snapshot(t,[quake,{...quake}]),t),true);
 assert.equal(b.read(t).history[0].versions.length,1);
});
test("malformed records or receipts reject safely without throwing",()=>{
 const b=createEyeEventCaptureBuffer();
 const s=snapshot(t);s.events.push(null);assert.equal(b.record(s,t),false);
 const f=snapshot(t);f.feeds[0]=null;assert.equal(b.record(f,t),false);
 assert.equal(b.read(t).captures,0);
});
