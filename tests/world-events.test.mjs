import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { normalizeNasaEvents,normalizeUsgsEvents,eventMarketResearchLens,WORLD_NASA_URL,WORLD_USGS_URL } from "../src/components/world/use-world-events.ts";

const now=Date.parse("2026-10-19T12:00:00.000Z");
const dated=(hoursAgo)=>new Date(now-hoursAgo*3600000).toISOString();

test("NASA georeferenced observations need a bounded real Point, official URL and fresh timestamp",()=>{
  const good={id:"EONET_111",title:"Test wildfire",link:"https://eonet.gsfc.nasa.gov/api/v3/events/EONET_111",
    categories:[{id:"wildfires"}],geometry:[{type:"Point",date:dated(4),coordinates:[22.1,41.2]}]};
  const polygon={...good,id:"EONET_222",geometry:[{type:"Polygon",date:dated(2),coordinates:[[[0,0],[1,0],[1,1],[0,0]]]}]};
  const future={...good,id:"EONET_333",geometry:[{type:"Point",date:dated(-4),coordinates:[22,41]}]};
  const badCoord={...good,id:"EONET_444",geometry:[{type:"Point",date:dated(2),coordinates:[200,99]}]};
  const badLink={...good,id:"EONET_555",link:"https://example.org/phishing"};
  const old={...good,id:"EONET_666",geometry:[{type:"Point",date:dated(200),coordinates:[22,41]}]};
  const results=normalizeNasaEvents({events:[good,polygon,future,badCoord,badLink,old]},now);
  assert.equal(results.length,1);
  assert.equal(results[0].source,"NASA EONET");
  assert.equal(results[0].category,"wildfire");
  assert.equal(results[0].longitude,22.1);
  assert.equal(results[0].observedAt,now-4*3600000);
  assert.equal(normalizeNasaEvents({},now).length,0);
});

test("USGS feed keeps only recent official Earthquake M4.5+ point events",()=>{
  const feature=(overrides={})=>({
    id:"quake-1",geometry:{type:"Point",coordinates:[48.3,-12.1,5.5]},
    properties:{title:"M 5.1 - Sample region",mag:5.1,time:now-8000,
      url:"https://earthquake.usgs.gov/earthquakes/eventpage/quake-1"},
    ...overrides,
  });
  const good=feature();
  const low=feature({id:"low",properties:{...good.properties,mag:4.4}});
  const bad=feature({id:"fake",properties:{...good.properties,url:"https://random-site.test/story"}});
  const stale=feature({id:"stale",properties:{...good.properties,time:now-9*86400000}});
  const results=normalizeUsgsEvents({features:[good,low,bad,stale]},now);
  assert.equal(results.length,1);
  assert.equal(results[0].source,"USGS");
  assert.equal(results[0].magnitude,5.1);
  assert.equal(results[0].longitude,48.3);
  assert.equal(normalizeUsgsEvents([],now).length,0);
});

test("VETO Eye labels market impact strictly as unverified research context",()=>{
  assert.match(eventMarketResearchLens("storm",false),/investigate/);
  assert.match(eventMarketResearchLens("volcano",true),/Проверить/);
  assert.match(WORLD_NASA_URL,/eonet\.gsfc\.nasa\.gov\/api\/v3\/events/);
  assert.match(WORLD_USGS_URL,/earthquake\.usgs\.gov\/earthquakes\/feed/);
});

test("Globe event observations are source-driven, not a fake demo event stream",()=>{
  const source=readFileSync(new URL("../src/components/world/veto-world-eye.tsx",import.meta.url),"utf8");
  const desk=readFileSync(new URL("../src/components/world/world-events-desk.tsx",import.meta.url),"utf8");
  const hook=readFileSync(new URL("../src/components/world/use-world-events.ts",import.meta.url),"utf8");
  assert.match(source,/const \{events,feeds\}=useWorldEvents\(\)/);
  assert.match(source,/drawWorld\(canvas\.current,frame\.current,size,selected,[\s\S]*?imagery,crispQuality,!!renderer\)/);
  assert.match(source,/onPointerUp=\{release\}/);
  assert.match(source,/onSelect=\{focusEvent\}/);
  assert.match(desk,/href=\{selectedEvent\.sourceUrl\}/);
  assert.match(desk,/eventMarketResearchLens\(selectedEvent\.category,ru\)/);
  assert.match(desk,/A measured price movement after an event never proves causality/);
  assert.match(hook,/getPublicWorldFeeds\(\)/);
  assert.match(hook,/Promise\.race/);
  assert.match(hook,/normalizeNasaEvents\(parsePayload\(nasaState\.payload\),now\)/);
  assert.match(hook,/function recent\(ms: number \| null/);
  assert.doesNotMatch(hook,/Math\.random\(|mockEvents|demoEvents/);
  assert.doesNotMatch(hook,/executeTrade|sendOrder|setKillSwitch/);
});


test("NASA/USGS transport is server-side, official allowlisted and never fabricates feed success",()=>{
  const feed=readFileSync(new URL("../src/components/world/world-source.functions.ts",import.meta.url),"utf8");
  const hook=readFileSync(new URL("../src/components/world/use-world-events.ts",import.meta.url),"utf8");
  const desk=readFileSync(new URL("../src/components/world/world-events-desk.tsx",import.meta.url),"utf8");
  assert.match(feed,/createServerFn\(\{method:"GET"\}\)/);
  assert.match(feed,/https:\/\/eonet\.gsfc\.nasa\.gov\/api\/v3\/events/);
  assert.match(feed,/https:\/\/earthquake\.usgs\.gov\/earthquakes\/feed/);
  assert.match(feed,/OFFICIAL_FEEDS\.map\(source=>getFeed\(source,now\)\)/);
  assert.match(feed,/Promise\.all\(/);
  assert.match(feed,/AbortSignal\.timeout\(SOURCE_TIMEOUT_MS\)/);
  assert.match(feed,/raw\.length>MAX_RESPONSE/);
  assert.match(feed,/INVALID_SCHEMA/);
  assert.match(feed,/SUCCESS_TTL_MS=4\*60_000/);
  assert.match(feed,/FAILURE_TTL_MS=45_000/);
  assert.match(feed,/source:feed\.source,state:"error",payload:null/);
  assert.match(hook,/result\.feeds\.find\(f=>f\.source==="NASA EONET"\)/);
  assert.match(hook,/result\.feeds\.find\(f=>f\.source==="USGS"\)/);
  assert.match(hook,/nasaState\?\.state==="ready"\?normalizeNasaEvents/);
  assert.match(hook,/usgsState\?\.state==="ready"\?normalizeUsgsEvents/);
  assert.match(hook,/generation\+\+/);
  assert.match(hook,/REQUEST_TIMEOUT_MS = 17_000/);
  assert.doesNotMatch(hook,/fetch\(WORLD_NASA_URL|fetch\(WORLD_USGS_URL/);
  assert.doesNotMatch(feed,/localStorage|setSession|bearer|privateApi|Math\.random\(/);
  assert.match(desk,/f\.fetchedAt!==null\?observedUtc\(f\.fetchedAt,ru\)/);
  assert.match(desk,/veto-world-events__impact-evidence/);
  assert.match(desk,/reaction\.eventId/);
  assert.match(desk,/row\.startPrice\.toLocaleString/);
  assert.match(desk,/row\.endPrice\.toLocaleString/);
  assert.match(desk,/row\.firstCandleAt/);
  assert.match(desk,/row\.lastCandleAt/);
  assert.match(desk,/not proven economic effects/);
});
