import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { normalizeNasaEvents,normalizeUsgsEvents,eventMarketResearchLens,WORLD_NASA_URL,WORLD_USGS_URL } from "../src/domain/world-event-sources.ts";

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
  assert.match(source,/const \{events,feeds,refreshing,refresh\}=useWorldEvents\(\)/);
  assert.match(source,/drawWorld\(canvas\.current,frame\.current,size,selected,[\s\S]*?imagery,crispQuality,!!renderer,liteMode,ru\)/);
  assert.match(source,/onPointerUp=\{release\}/);
  assert.match(source,/onSelect=\{focusEvent\}/);
  assert.match(desk,/href=\{selectedEvent\.sourceUrl\}/);
  assert.match(desk,/eventMarketResearchLens\(selectedEvent\.category,ru\)/);
  assert.match(desk,/A measured price movement after an event never proves causality/);
  assert.match(hook,/cache:"no-store"/);
  assert.match(hook,/Promise\.allSettled/);
  assert.match(hook,/Invalid official feed schema/);
  const validation=readFileSync(new URL("../src/domain/world-event-sources.ts",import.meta.url),"utf8");
  assert.match(validation,/function recent\(ms: number \| null/);
  assert.match(hook,/getPublicWorldObservations\(\)/);
  assert.match(hook,/server\.feeds\.some\(f=>f\.state==="ready"\)/);
  assert.doesNotMatch(hook,/Math\.random\(|mockEvents|demoEvents/);
  assert.doesNotMatch(hook,/executeTrade|sendOrder|setKillSwitch/);
});


test("server-first NASA and USGS route is public, source-locked, and fail-closed",()=>{
  const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
  const server=read("src/components/world/world-feed.functions.ts");
  const hook=read("src/components/world/use-world-events.ts");
  const normalized=read("src/domain/world-event-sources.ts");
  const desk=read("src/components/world/world-events-desk.tsx");
  const eye=read("src/components/world/veto-world-eye.tsx");
  assert.match(server,/getPublicWorldObservations=createServerFn\(\{method:"GET"\}\)/);
  assert.match(server,/Promise\.allSettled\(/);
  assert.match(server,/getOfficialJson\(WORLD_NASA_URL,"events"\)/);
  assert.match(server,/getOfficialJson\(WORLD_USGS_URL,"features"\)/);
  assert.match(server,/normalizeNasaEvents\(results\[0\]\.value,when\)/);
  assert.match(server,/normalizeUsgsEvents\(results\[1\]\.value,when\)/);
  assert.match(server,/MAX_JSON_BYTES/);
  assert.match(server,/AbortSignal\.timeout\(TIMEOUT_MS\)/);
  assert.match(server,/cached=\{/);
  assert.match(server,/inFlight=job/);
  assert.match(server,/snapshot\.feeds\.every\(f=>f\.state==="error"\)/);
  assert.doesNotMatch(server,/localStorage|supabase|privateKey|token|Math\.random|mockEvents|sendOrder/);
  assert.match(hook,/getPublicWorldObservations\(\)\.catch\(\(\)=>null\)/);
  assert.match(hook,/Promise\.race\(/);
  assert.match(hook,/getJson\(WORLD_NASA_URL,"events",c\.signal\)/);
  assert.match(hook,/getJson\(WORLD_USGS_URL,"features",c\.signal\)/);
  assert.match(hook,/setSnapshot\(server\)/);
  assert.match(hook,/if\(alive\)setRefreshing\(false\)/);
  assert.match(hook,/const refresh=useCallback\(\(\)=>setRevision\(x=>x\+1\),\[\]\)/);
  assert.match(normalized,/function officialLink\(/);
  assert.match(normalized,/function recent\(ms: number \| null/);
  assert.match(desk,/onRefresh:\(\)=>void/);
  assert.match(desk,/onClick=\{onRefresh\}/);
  assert.match(desk,/Last source check:/);
  assert.match(eye,/const \{events,feeds,refreshing,refresh\}=useWorldEvents\(\)/);
  assert.match(eye,/onRefresh=\{refresh\}/);
});


test("Market Impact Explorer makes each BTC return auditable instead of showing naked percentages",()=>{
  const desk=readFileSync(new URL("../src/components/world/world-events-desk.tsx",import.meta.url),"utf8");
  const styles=readFileSync(new URL("../src/components/world/world-events-desk.css",import.meta.url),"utf8");
  assert.match(desk,/veto-world-events__impact-evidence/);
  assert.match(desk,/row\.startPrice!==null && row\.endPrice!==null/);
  assert.match(desk,/row\.firstCandleAt!==null && row\.lastCandleAt!==null/);
  assert.match(desk,/observedUtc\(row\.firstCandleAt,ru\)/);
  assert.match(desk,/observedUtc\(row\.lastCandleAt,ru\)/);
  assert.match(desk,/row\.startPrice\.toLocaleString/);
  assert.match(desk,/row\.endPrice\.toLocaleString/);
  assert.match(desk,/veto-world-events__reaction-audit/);
  assert.match(desk,/reaction\.exchange/);
  assert.match(desk,/reaction\.eventId/);
  assert.match(desk,/not proven economic effects/);
  assert.match(styles,/\.veto-world-events__impact-evidence/);
  assert.match(styles,/\.veto-world-events__reaction-audit/);
  assert.match(styles,/max-width:480px/);
});
