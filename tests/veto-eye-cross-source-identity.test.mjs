import test from "node:test";
import assert from "node:assert/strict";
import {normalizeNasaEvents,usgsEventPageId} from "../src/domain/world-event-sources.ts";
import {buildEyeEventHistory,eyeCrossSourceReferences} from "../src/domain/eye-event-history.ts";
import {createEyeEventCaptureBuffer} from "../src/domain/eye-event-capture.server.ts";
const t=1800000000000;
const url="https://earthquake.usgs.gov/earthquakes/eventpage/abc";
const quake={id:"usgs:abc",source:"USGS",title:"Earthquake",category:"earthquake",observedAt:t-1000,latitude:40,longitude:30,magnitude:5,sourceUrl:url};
const nasa={...quake,id:"nasa:xyz",source:"NASA EONET",sourceUrl:"https://eonet.gsfc.nasa.gov/api/v3/events/xyz",magnitude:null,usgsReferences:[url]};
const snapshot=(at,events)=>({events,feeds:["NASA EONET","USGS"].map(source=>({source,state:"ready",fetchedAt:at,count:events.filter(e=>e.source===source).length}))});
const capture=(at,events)=>({capturedAt:at,snapshot:snapshot(at,events)});
test("EONET preserves exact declared reference URLs only",()=>{
 const raw={events:[{id:"xyz",title:"Event",link:nasa.sourceUrl,geometry:[{type:"Point",date:new Date(t-1000).toISOString(),coordinates:[30,40]}],sources:[{id:"USGS",url},{id:"duplicate",url},{id:"untrusted",url:"https://example.org/abc"}]}]};
 assert.deepEqual(normalizeNasaEvents(raw,t)[0].usgsReferences,[url]);
});
test("strict event-page URLs refuse redirects, credentials, query, invalid path IDs",()=>{
 assert.equal(usgsEventPageId(url),"abc");
 for(const u of [url+"?next=abc",url+"#section",url+"/executive","https://earthquake.usgs.gov.evil/earthquakes/eventpage/abc","https://user@earthquake.usgs.gov/earthquakes/eventpage/abc","https://earthquake.usgs.gov/earthquakes/eventpage/.."])assert.equal(usgsEventPageId(u),null);
});
test("similar event metadata does not establish identity",()=>{
 const h=buildEyeEventHistory([capture(t,[quake,{...nasa,usgsReferences:[]}])],t);
 assert.equal(h.length,2);assert.deepEqual(eyeCrossSourceReferences(h,t),[]);
});
test("explicit reference binds to actual captured target, not a merged event",()=>{
 const h=buildEyeEventHistory([capture(t,[nasa]),capture(t+1,[quake])],t+1);
 assert.deepEqual(eyeCrossSourceReferences(h,t),[]);
 assert.deepEqual(eyeCrossSourceReferences(h,t+1),[{fromId:nasa.id,toId:quake.id,referenceUrl:url,availableAt:t+1,relation:"EXPLICIT_SOURCE_REFERENCE",sameEventVerified:false}]);
 assert.equal(h.length,2);
});
test("later removed reference does not rewrite earlier replay",()=>{
 const h=buildEyeEventHistory([capture(t,[nasa,quake]),capture(t+1,[{...nasa,usgsReferences:[]}])],t+1);
 assert.equal(eyeCrossSourceReferences(h,t).length,1);
 assert.equal(eyeCrossSourceReferences(h,t+1).length,0);
});
test("reference lineage is immutable and wired to capture view",()=>{
 const b=createEyeEventCaptureBuffer();const e={...nasa,usgsReferences:[url]};
 assert.equal(b.record(snapshot(t,[e,quake]),t),true);
 e.usgsReferences.length=0;
 const view=b.read(t);assert.equal(view.crossReferences.length,1);
 view.history.find(h=>h.id===nasa.id).versions[0].event.usgsReferences.length=0;
 assert.equal(b.read(t).crossReferences.length,1);
});
test("wrong target URL does not establish reference edge",()=>{
 const h=buildEyeEventHistory([capture(t,[nasa,{...quake,sourceUrl:url+"2"}])],t);
 assert.deepEqual(eyeCrossSourceReferences(h,t),[]);
});
