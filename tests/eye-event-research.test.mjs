import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {eyeReplayDays,eyeReplayWindow,withinEyeWindow,eyeRadarItems,
  verifyMinuteClose,measuredBtcReaction,eyeObservedContrast,EYE_SPOT_SYMBOLS} from "../src/domain/eye-event-research.ts";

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
  assert.match(observations,/getMeasuredWorldReaction\(\{data:\{eventId:id,symbol\}\}\)/);
  assert.match(observations,/veto-eye-market-impact/);
  assert.match(observations,/A measured price movement after an event never proves causality/);
  assert.match(server,/lookupOfficial\(id\)/);
  assert.match(server,/normalizeNasaEvents\(raw,now\)/);
  assert.match(server,/normalizeUsgsEvents\(raw,now\)/);
  assert.match(server,/WORLD_USGS_URL/);
  assert.match(server,/getMeasuredWorldReaction=createServerFn/);
  assert.match(server,/q\.searchParams\.set\("symbol",symbol\)/);
  assert.doesNotMatch(server,/sendOrder|tradeExecution|setKillSwitch|Math\.random\(/);
  assert.match(css, /@media\(max-width:680px\)/);
  assert.match(css, /data-veto-appearance="light"/);
});


test("pre-event BTC baseline requires validated Binance candles on both sides of the prior hour",()=>{
  const eventAt=now-4*DAY;
  const candle=(minute,close)=>[
    eventAt+minute*60000,"0","0","0",String(close),"0",eventAt+minute*60000+59999,
  ];
  const candles={
    "-60":[candle(-60,98000)],
    "0":[candle(0,100000)],
    "15":[candle(15,100500)],
    "60":[candle(60,99750)],
    "1440":[candle(1440,101000)],
  };
  const measured=measuredBtcReaction("usgs:quake",eventAt,candles,now);
  assert.equal(measured.baseline60m.status,"OBSERVED");
  assert.ok(Math.abs((measured.baseline60m.changePct??0)-(100000/98000-1)*100)<1e-9);
  assert.equal(measured.baseline60m.startPrice,98000);
  assert.equal(measured.baseline60m.endPrice,100000);
  assert.equal(measured.baseline60m.firstCandleAt,eventAt-60*60000);
  assert.equal(measured.baseline60m.lastCandleAt,eventAt);
  assert.equal(measured.rows.length,3);
  assert.equal(measured.rows[1]?.status,"OBSERVED");
  assert.ok(measured.rows[1]?.changePct!==measured.baseline60m.changePct);
  const missing=measuredBtcReaction("usgs:quake",eventAt,{...candles,"-60":[]},now);
  assert.equal(missing.baseline60m.status,"NOT_MEASURED");
  assert.equal(missing.baseline60m.changePct,null);
  assert.equal(missing.rows[1]?.status,"OBSERVED","post-event evidence must survive missing prior data");
  const tooRecent=measuredBtcReaction("usgs:quake",now-30000,{
    "-60":[[now-30000-3600000,"0","0","0","95000","0",now-30000-3600000+59999]],
    "0":[[now-30000,"0","0","0","100000","0",now-30000+59999]],
  },now);
  assert.equal(tooRecent.baseline60m.status,"NOT_MEASURED","unfinished event candle is not valid");
});

test("pre/post context never implies a proven causal impact or allows trading",()=>{
  const domain=source("src/domain/eye-event-research.ts");
  const server=source("src/components/world/world-reaction.functions.ts");
  const desk=source("src/components/world/world-events-desk.tsx");
  const styles=source("src/components/world/world-events-desk.css");
  assert.match(server,/const offsets=\[-60,0,15,60,1440\] as const/);
  assert.match(server,/lookupOfficial\(id\)/);
  assert.match(server,/normalizeUsgsEvents\(raw,now\)/);
  assert.match(server,/normalizeNasaEvents\(raw,now\)/);
  assert.match(domain,/const before=verifyMinuteClose\(candles\["-60"\],observedAt-60\*60000\)/);
  assert.match(domain,/baseValid\?baseChange:null/);
  assert.match(desk,/reaction\.baseline60m\.status==="OBSERVED"/);
  assert.match(desk,/veto-world-events__baseline-audit/);
  assert.match(desk,/Before\/after returns cannot prove causation/);
  assert.match(desk,/baseline60m\.firstCandleAt/);
  assert.match(desk,/baseline60m\.lastCandleAt/);
  assert.match(styles,/veto-world-events__baseline/);
  assert.doesNotMatch(server,/sendOrder|executeTrade|setKillSwitch|Math\.random\(/);
});


test("BTC and ETH share strict real-candle validation without sharing exchange symbol",()=>{
  assert.deepEqual(EYE_SPOT_SYMBOLS,["BTCUSDT","ETHUSDT"]);
  const eventAt=Date.parse("2026-10-17T12:00:00Z");
  const later=eventAt+3*86400000;
  const candle=(at,price)=>[at,"0","0","0",String(price),"0",at+59999];
  const rows={
    "-60":[candle(eventAt-3600000,98)],
    "0":[candle(eventAt,100)],
    "60":[candle(eventAt+3600000,103)],
  };
  const bitcoin=measuredBtcReaction("usgs:real",eventAt,rows,later);
  const ether=measuredBtcReaction("usgs:real",eventAt,rows,later,"ETHUSDT");
  assert.equal(bitcoin.symbol,"BTCUSDT");
  assert.equal(ether.symbol,"ETHUSDT");
  const contrast=eyeObservedContrast(ether);
  assert.ok(contrast);
  assert.ok(Math.abs(contrast.beforePct-(100/98-1)*100)<1e-9);
  assert.ok(Math.abs(contrast.afterPct-3)<1e-9);
  assert.ok(Math.abs(contrast.axisPct-Math.max(Math.abs(contrast.beforePct),Math.abs(contrast.afterPct)))<1e-9);
  const missing=measuredBtcReaction("usgs:real",eventAt,{"0":rows["0"]},later,"ETHUSDT");
  assert.equal(eyeObservedContrast(missing),null);
});

test("public Evidence Chain links map focus to source and isolated BTC/ETH price windows",()=>{
  const server=source("src/components/world/world-reaction.functions.ts");
  const desk=source("src/components/world/world-events-desk.tsx");
  const globe=source("src/components/world/veto-world-eye.tsx");
  const policy=source("src/components/world/world-policy-desk.tsx");
  assert.match(server,/raw\?\.symbol==="ETHUSDT"\?"ETHUSDT" as const:"BTCUSDT" as const/);
  assert.match(server,/const cacheKey=id\+"\|"\+symbol/);
  assert.match(server,/const cacheKey=data\.eventId\+"\|"\+data\.symbol/);
  assert.match(server,/q\.searchParams\.set\("symbol",symbol\)/);
  assert.match(server,/measuredBtcReaction\(id,event\.observedAt,candles,now,symbol\)/);
  assert.match(desk,/aria-pressed=\{symbol===next\}/);
  assert.match(desk,/setSymbol\(next\)/);
  assert.match(desk,/const contrast=reaction\?eyeObservedContrast\(reaction\):null/);
  assert.match(desk,/veto-world-events__contrast-track/);
  assert.match(desk,/not event attribution/);
  assert.match(globe,/onWorld=\{inspectRadarEvent\}/);
  assert.match(globe,/id="veto-eye-stage"/);
  assert.match(globe,/setFilter\("all"\);setActivePolicyId\(null\);setSelectedEventId\(observation\.id\)/);
  assert.match(globe,/scrollEvidence\("veto-eye-market-impact"\)/);
  assert.match(globe,/chosenEvent\.sourceUrl/);
  assert.match(policy,/id="veto-eye-policy"/);
  assert.doesNotMatch(server,/sendOrder|executeTrade|setKillSwitch/);
});
