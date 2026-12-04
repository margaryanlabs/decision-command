import test from "node:test";
import assert from "node:assert/strict";
import {normalizeNasaEvents,normalizeUsgsEvents} from "../src/domain/world-event-sources.ts";
import {buildEyeEventHistory,eyeEventRevisions} from "../src/domain/eye-event-history.ts";
import {createEyeEventCaptureBuffer} from "../src/domain/eye-event-capture.server.ts";
const t=1800000000000;
const url="https://earthquake.usgs.gov/earthquakes/eventpage/abc";
const quake={id:"usgs:abc",source:"USGS",title:"Earthquake",category:"earthquake",observedAt:t-1000,latitude:40,longitude:30,magnitude:5,sourceUrl:url};
const nasa={...quake,id:"nasa:xyz",source:"NASA EONET",sourceUrl:"https://eonet.gsfc.nasa.gov/api/v3/events/xyz",category:"wildfire",magnitude:null};
const snapshot=(at,events)=>({events,feeds:["NASA EONET","USGS"].map(source=>({source,state:"ready",fetchedAt:at,count:events.filter(e=>e.source===source).length}))});
const capture=(at,events)=>({capturedAt:at,snapshot:snapshot(at,events)});
test("diffs are field-specific and visible only after capture",()=>{
 const h=buildEyeEventHistory([capture(t,[quake]),capture(t+100,[{...quake,magnitude:5.2,latitude:41}])],t+100);
 assert.deepEqual(eyeEventRevisions(h,t),[]);
 const [r]=eyeEventRevisions(h,t+100);
 assert.deepEqual(r.changes,[{field:"latitude",before:40,after:41},{field:"magnitude",before:5,after:5.2}]);
 assert.equal(r.kind,"OBSERVATION_CHANGED");assert.equal(r.correctionVerified,false);assert.equal(r.retractionVerified,false);
});
test("USGS provider updated clock is retained but not a correction",()=>{
 const raw={features:[{id:"abc",properties:{title:quake.title,time:quake.observedAt,updated:t-100,mag:5,url},geometry:{type:"Point",coordinates:[30,40]}}]};
 const e=normalizeUsgsEvents(raw,t)[0];assert.equal(e.providerUpdatedAt,t-100);
 const h=buildEyeEventHistory([capture(t,[e]),capture(t+100,[{...e,providerUpdatedAt:t+50}])],t+100);
 const [r]=eyeEventRevisions(h,t+100);assert.equal(r.kind,"PROVIDER_METADATA_CHANGED");assert.equal(r.correctionVerified,false);
 raw.features[0].properties.updated=t+1000;assert.equal(normalizeUsgsEvents(raw,t)[0].providerUpdatedAt,undefined);
});
test("EONET closure metadata is not a retraction and is cutoff-bound",()=>{
 const raw={events:[{id:"xyz",title:nasa.title,link:nasa.sourceUrl,closed:new Date(t-100).toISOString(),categories:[{id:"wildfires"}],geometry:[{type:"Point",date:new Date(t-1000).toISOString(),coordinates:[30,40]}]}]};
 const e=normalizeNasaEvents(raw,t)[0];assert.equal(e.providerClosedAt,t-100);
 const h=buildEyeEventHistory([capture(t,[nasa]),capture(t+1,[e])],t+1);
 assert.deepEqual(eyeEventRevisions(h,t),[]);
 const [r]=eyeEventRevisions(h,t+1);assert.equal(r.kind,"PROVIDER_METADATA_CHANGED");assert.equal(r.retractionVerified,false);
 raw.events[0].closed=new Date(t+1000).toISOString();assert.equal(normalizeNasaEvents(raw,t)[0].providerClosedAt,undefined);
});
test("disappearance and exact repetitions are not revisions",()=>{
 const h=buildEyeEventHistory([capture(t,[quake]),capture(t+1,[]),capture(t+2,[quake])],t+2);
 assert.deepEqual(eyeEventRevisions(h,t+2),[]);
});
test("reference ordering is immaterial but removal is an observation change",()=>{
 const u2=url+"2",a={...nasa,usgsReferences:[url,u2]},b={...nasa,usgsReferences:[u2,url]};
 const h=buildEyeEventHistory([capture(t,[a]),capture(t+1,[b]),capture(t+2,[{...nasa,usgsReferences:[]}])],t+2);
 const [r]=eyeEventRevisions(h,t+2);assert.equal(r.availableAt,t+2);assert.deepEqual(r.changes,[{field:"usgsReferences",before:[url,u2],after:[]}]);
});
test("revisions are available through retained capture view, never invented for evicted baseline",()=>{
 const b=createEyeEventCaptureBuffer(2);b.record(snapshot(t,[quake]),t);b.record(snapshot(t+1,[{...quake,magnitude:6}]),t+1);
 assert.equal(b.read(t+1).revisions.length,1);
 b.record(snapshot(t+2,[{...quake,magnitude:6}]),t+2);
 assert.equal(b.read(t).revisions,null);assert.deepEqual(b.read(t+2).revisions,[]);
});
test("ambiguous version times and wrong-source metadata fail closed",()=>{
 const h=[{id:quake.id,versions:[{event:quake,availableAt:t},{event:{...quake,magnitude:6},availableAt:t}]}];
 assert.equal(eyeEventRevisions(h,t),null);
 const b=createEyeEventCaptureBuffer();assert.equal(b.record(snapshot(t,[{...quake,providerClosedAt:t}]),t),false);
});
