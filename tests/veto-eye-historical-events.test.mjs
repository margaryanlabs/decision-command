import test from "node:test";
import assert from "node:assert/strict";
import {compareEyeHistoricalEvents,buildEyeEventHistory} from "../src/domain/eye-event-history.ts";
import {createEyeEventCaptureBuffer} from "../src/domain/eye-event-capture.server.ts";
const t=1800000000000;
const event=(id,observedAt,longitude=30)=>({id:"usgs:"+id,source:"USGS",title:id,category:"earthquake",observedAt,latitude:40,longitude,magnitude:5,sourceUrl:"https://earthquake.usgs.gov/earthquakes/eventpage/"+id});
const snap=(at,events)=>({events,feeds:["NASA EONET","USGS"].map(source=>({source,state:"ready",fetchedAt:at,count:events.filter(e=>e.source===source).length}))});
const cap=(at,events)=>({capturedAt:at,snapshot:snap(at,events)});
const anchor=event("anchor",t-1000),near=event("near",t-5000,30.1),far=event("far",t-6000,40);
test("same-provider earlier captures sorted by geographic distance",()=>{
 const h=buildEyeEventHistory([cap(t-2000,[near,far]),cap(t,[anchor])],t);
 const r=compareEyeHistoricalEvents(h,anchor.id,t,1);
 assert.equal(r.eligibleCount,2);assert.equal(r.matches[0].event.id,near.id);
 assert.equal(r.marketReactionStatus,"NOT_ARCHIVED");assert.equal(r.predictiveEvidence,false);
});
test("late-discovered historical events and same-capture records excluded",()=>{
 const h=buildEyeEventHistory([cap(t,[anchor,near]),cap(t+1,[far])],t+1);
 assert.equal(compareEyeHistoricalEvents(h,anchor.id,t+1).eligibleCount,0);
 assert.equal(compareEyeHistoricalEvents(h,anchor.id,t-1),null);
});
test("later revisions do not rewrite first-capture features or ranking",()=>{
 const h=buildEyeEventHistory([cap(t-2000,[near,far]),cap(t,[anchor]),cap(t+1,[{...near,longitude:170,magnitude:8}])],t+1);
 const r=compareEyeHistoricalEvents(h,anchor.id,t+1);
 assert.equal(r.matches[0].event.longitude,30.1);assert.equal(r.matches[0].magnitudeDifference,0);
});
test("other providers and categories do not become comparable cohorts",()=>{
 const n={...near,id:"nasa:x",source:"NASA EONET",sourceUrl:"https://eonet.gsfc.nasa.gov/api/v3/events/x",magnitude:null};
 const h=buildEyeEventHistory([cap(t-2000,[n]),cap(t,[anchor])],t);
 assert.equal(compareEyeHistoricalEvents(h,anchor.id,t).eligibleCount,0);
});
test("invalid cutoff, duplicate versions and invalid limit rejected",()=>{
 const h=buildEyeEventHistory([cap(t,[anchor])],t);
 assert.equal(compareEyeHistoricalEvents(h,anchor.id,NaN),null);
 assert.equal(compareEyeHistoricalEvents(h,anchor.id,t,26),null);
 assert.equal(compareEyeHistoricalEvents([{...h[0],versions:[...h[0].versions,...h[0].versions]}],anchor.id,t),null);
});
test("capture comparison refuses truncated retention and isolates caller mutation",()=>{
 const b=createEyeEventCaptureBuffer(2);
 b.record(snap(t-2000,[near]),t-2000);b.record(snap(t,[anchor]),t);
 const r=b.compare(anchor.id,t);assert.equal(r.matches.length,1);
 r.matches[0].event.longitude=90;assert.equal(b.compare(anchor.id,t).matches[0].event.longitude,30.1);
 b.record(snap(t+1,[anchor]),t+1);assert.equal(b.compare(anchor.id,t+1),null);
});
test("distance handles antimeridian rather than treating nearby points as far",()=>{
 const a={...anchor,longitude:179.9},n={...near,longitude:-179.9};
 const h=buildEyeEventHistory([cap(t-2000,[n]),cap(t,[a])],t);
 assert.ok(compareEyeHistoricalEvents(h,a.id,t).matches[0].distanceKm<25);
});
