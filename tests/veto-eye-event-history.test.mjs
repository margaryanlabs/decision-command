import test from "node:test";
import assert from "node:assert/strict";
import {buildEyeEventHistory} from "../src/domain/eye-event-history.ts";
const t=1800000000000;
const event={id:"usgs:abc",source:"USGS",title:"Observed earthquake",category:"earthquake",observedAt:t-1000,latitude:40,longitude:30,magnitude:5,sourceUrl:"https://earthquake.usgs.gov/earthquakes/eventpage/abc"};
const capture=(at,events=[event],state="ready")=>({capturedAt:at,snapshot:{events,feeds:[{source:"USGS",state,fetchedAt:at,count:events.filter(e=>e.source==="USGS").length},{source:"NASA EONET",state,fetchedAt:at,count:events.filter(e=>e.source==="NASA EONET").length}]}});
test("revisions use capture availability, never occurrence time",()=>{
 const captures=[capture(t+2000,[{...event,magnitude:5.2}]),capture(t),capture(t+1000)];
 assert.deepEqual(buildEyeEventHistory(captures,t-1),[]);
 assert.equal(buildEyeEventHistory(captures,t+1000)[0].versions.length,1);
 assert.deepEqual(buildEyeEventHistory(captures,t+2000)[0].versions.map(v=>[v.availableAt,v.event.magnitude]),[[t,5],[t+2000,5.2]]);
});
test("similar observations from different providers remain separate",()=>{
 const nasa={...event,id:"nasa:abc",source:"NASA EONET",sourceUrl:"https://eonet.gsfc.nasa.gov/api/v3/events/abc",magnitude:null};
 assert.equal(buildEyeEventHistory([capture(t,[event,nasa])],t).length,2);
});
test("missing or failed feed is not a retraction",()=>{
 const h=buildEyeEventHistory([capture(t),capture(t+1000,[],"error"),capture(t+2000,[],"ready")],t+2000);
 assert.equal(h[0].versions.length,1);
});
test("conflicting identities and duplicate capture times fail closed",()=>{
 assert.equal(buildEyeEventHistory([capture(t,[event,{...event,magnitude:6}])],t),null);
 assert.equal(buildEyeEventHistory([capture(t),capture(t)],t),null);
});
test("wrong source, future observations and failed collection are excluded",()=>{
 for(const e of [{...event,id:"nasa:abc"},{...event,sourceUrl:"https://example.com/abc"},{...event,observedAt:t+1}])assert.deepEqual(buildEyeEventHistory([capture(t,[e])],t),[]);
 assert.deepEqual(buildEyeEventHistory([capture(t,[event],"error")],t),[]);
});
test("identical records collapse; caller mutation cannot change returned history",()=>{
 const e={...event};const h=buildEyeEventHistory([capture(t,[e,e])],t);e.magnitude=8;
 assert.equal(h[0].versions.length,1);assert.equal(h[0].versions[0].event.magnitude,5);
});
