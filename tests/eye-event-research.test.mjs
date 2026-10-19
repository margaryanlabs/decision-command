import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {eyeReplayDays,eyeReplayWindow,withinEyeWindow,eyeRadarItems,
  verifyMinuteClose,measuredBtcReaction} from "../src/domain/eye-event-research.ts";

const now=Date.parse("2026-10-19T12:00:00Z"),DAY=86400000;
const source=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const observation=(id,at)=>({id,title:id,observedAt:at,category:"earthquake",source:"USGS",
  sourceUrl:"https://earthquake.usgs.gov/earthquakes/eventpage/"+id,magnitude:5.1,latitude:40,longitude:-74});
const publication=(id,at)=>({id,title:id,publishedAt:at,source:"FED_MONETARY",category:"monetary_policy",
  sourceUrl:"https://www.federalreserve.gov/newsevents/pressreleases/"+id,
  publisherCity:"Washington, D.C.",publisherLat:38,publisherLon:-77});

test("seven-day UTC replay is strictly bounded, sorted, and mixes only actual entries",()=>{
  const days=eyeReplayDays(now);
  assert.equal(days.length,7);
  assert.equal(days[0],Date.parse("2026-10-19T00:00:00Z"));
  assert.equal(days[6],days[0]-6*DAY);
  const window=eyeReplayWindow(days[1]);
  assert.deepEqual(window,{start:days[1],end:days[1]+DAY});
  assert.equal(eyeReplayWindow("recent"),null);
  assert.equal(withinEyeWindow(days[1],window),true);
  assert.equal(withinEyeWindow(days[1]+DAY-1,window),true);
  assert.equal(withinEyeWindow(days[1]-1,window),false);
  assert.equal(withinEyeWindow(days[1]+DAY,window),false);
  const list=eyeRadarItems(
    [observation("quake",days[1]+400),observation("outside",days[2])],
    [publication("fed",days[1]+900)],window);
  assert.deepEqual(list.map(x=>x.id),["fed","quake"]);
  assert.deepEqual(list.map(x=>x.kind),["publication","observation"]);
  assert.equal(eyeRadarItems([],[],null).length,0);
});
test("reaction calculator rejects missing, invalid, future and incomplete price windows",()=>{
  const eventAt=now-3*DAY;
  const candle=(offset,close)=>[eventAt+offset*60000,"0","0","0",String(close),"0",eventAt+offset*60000+59999];
  const good={"0":[candle(0,100000)],"15":[candle(15,101000)],
    "60":[candle(60,99000)],"1440":[candle(1440,105000)]};
  const rows=measuredBtcReaction("usgs:real",eventAt,good,now).rows;
  assert.deepEqual(rows.map(x=>x.status),["OBSERVED","OBSERVED","OBSERVED"]);
  assert.ok(Math.abs((rows[0]?.changePct??0)-1)<1e-9);
  assert.ok(Math.abs((rows[1]?.changePct??0)+1)<1e-9);
  assert.ok(Math.abs((rows[2]?.changePct??0)-5)<1e-9);
  assert.equal(verifyMinuteClose([candle(0,-25)],eventAt),null);
  assert.equal(verifyMinuteClose([[eventAt,0,0,0,"fake",0,eventAt+59999]],eventAt),null);
  assert.equal(verifyMinuteClose([candle(0,100)],eventAt+180000),null);
  assert.equal(verifyMinuteClose([[eventAt,0,0,0,100,0,eventAt+59999]],eventAt),null);
  const lacking=measuredBtcReaction("nasa:EONET",eventAt,{"0":good["0"]},now);
  assert.ok(lacking.rows.every(x=>x.status==="NOT_MEASURED"));
  assert.ok(lacking.rows.every(x=>x.changePct===null));
  const future=measuredBtcReaction("usgs:real",now-10*60000,good,now);
  assert.ok(future.rows.every(x=>x.status==="NOT_MEASURED"));
});
test("public world radar is time-scoped, source-attributed, and never uses mock signals",()=>{
  const globe=source("src/components/world/veto-world-eye.tsx");
  const radar=source("src/components/world/eye-event-radar.tsx");
  const policy=source("src/components/world/world-policy-desk.tsx");
  const observations=source("src/components/world/world-events-desk.tsx");
  const server=source("src/components/world/world-reaction.functions.ts");
  const css=source("src/components/world/eye-event-radar.css");
  assert.match(globe,/<EyeEventRadar/);
  assert.match(globe,/visibleEvents=events\.filter/);
  assert.match(globe,/visiblePolicyDocs=policyDocs\.filter/);
  assert.match(globe,/events=\{visibleEvents\}/);
  assert.match(globe,/replayWindow=\{replayWindow\}/);
  assert.match(radar,/eyeRadarItems\(events,publications,window\)/);
  assert.match(radar,/onClick=\{\(\)=>onPeriod\(day\)\}/);
  assert.match(radar,/onWorld\(item\.event\)/);
  assert.match(radar,/onPolicy\(item\.publication\)/);
  assert.match(radar,/href=\{url\}/);
  assert.match(radar,/not a point-in-time VETO decision archive/);
  assert.match(policy,/withinEyeWindow\(p\.publishedAt,replayWindow\)/);
  assert.match(observations,/getMeasuredWorldReaction\(\{data:\{eventId:id\}\}\)/);
  assert.match(observations,/veto-eye-market-impact/);
  assert.match(observations,/A measured price movement after an event never proves causality/);
  assert.match(server,/lookupOfficial\(id\)/);
  assert.match(server,/normalizeNasaEvents\(raw,now\)/);
  assert.match(server,/normalizeUsgsEvents\(raw,now\)/);
  assert.match(server,/WORLD_USGS_URL/);
  assert.match(server,/getMeasuredWorldReaction=createServerFn/);
  assert.match(server,/symbol","BTCUSDT"/);
  assert.doesNotMatch(server,/sendOrder|tradeExecution|setKillSwitch|Math\.random\(/);
  assert.match(css, /@media\(max-width:680px\)/);
  assert.match(css, /data-veto-appearance="light"/);
});
