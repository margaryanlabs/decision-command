import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {classifyEyePriority,priorityName,priorityTagName,eyePriorityReason,isOfficialEyeUrl} from "../src/domain/eye-lite-priority.ts";

const read=(path)=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const now=Date.parse("2026-11-12T14:00:00Z");
const article=(title,topic,source,delta=3600000,url="https://example.com/story")=>({
 id:title,title,url,source,publishedAt:now-delta,
 topic,language:"English",assets:[]
});

test("priority tags are source-and-keyword grounded, not fabricated market impact",()=>{
 const official=classifyEyePriority(article("FOMC interest rate decision on inflation","MACRO","Federal Reserve",3600000,"https://www.federalreserve.gov/newsevents/pressreleases/monetary20261112a.htm"),now);
 const hack=classifyEyePriority(article("Hackers steal customer data","GENERAL","ForkLog"),now);
 assert.equal(official.level,"FOCUS");
 assert.equal(official.official,true);
 assert.equal(official.tag,"CENTRAL_BANK");
 assert.ok(official.relevance>hack.relevance);
 assert.notEqual(hack.level,"FOCUS");
 assert.equal(hack.tag,"SECURITY");
 assert.equal(priorityName("FOCUS",true),"Важное");
 assert.equal(priorityTagName("ENERGY",true),"Энергетика");
 assert.deepEqual(official.reasons.filter(x=>x==="OFFICIAL_SOURCE"),["OFFICIAL_SOURCE"]);
});
test("private or fake signal mechanics never touch the new Trader Brief",()=>{
 const code=read("src/components/charts/veto-eye-trader-brief.tsx");
 const domain=read("src/domain/eye-lite-priority.ts");
 assert.match(code,/classifyEyePriority/);
 assert.match(code,/data-tier=\{level\}/);
 assert.match(code,/priorityTagName\(tag,ru\)/);
 assert.match(code,/current\.realizedVol24hPct/);
 assert.match(code,/current\.fundingRate/);
 assert.match(code,/current\.openInterestUsd/);
 assert.match(code,/eyePrice\(current\.markPx,ru\)/);
 assert.match(code,/onInspect\(article\.id\)/);
 assert.match(code,/eyePriorityReason\(reason,ru\)/);
 assert.match(code,/\["PRIORITY","ALL","FOCUS","WATCH","CONTEXT"\]/);\n assert.match(code,/useState<FilterValue>\("PRIORITY"\)/);\n assert.match(code,/x\.level==="FOCUS"\|\|x\.level==="WATCH"/);
 assert.match(code,/rel="noopener noreferrer"/);
 assert.match(domain,/not an AI confidence score/);
 assert.doesNotMatch(code+domain,/Math\.random|guaranteed profit|placeOrder|service_role|SUPABASE_SERVICE_ROLE/i);
});
test("interactive map has verified policy-source tags, finance/world switches and no global news geolocation",()=>{
 const earth=read("src/components/world/veto-world-eye.tsx");
 assert.match(earth,/vel-globe-source-ribbon/);
 assert.match(earth,/policyPins/);
 assert.match(earth,/source==="FED_MONETARY"/);
 assert.match(earth,/ctx\.roundRect\(tx,ty,width,23,7\)/);
 assert.match(earth,/onClick=\{\(\)=>\{setLiteLayer\("policy"\);focusPolicy\(doc\);\}\}/);
 assert.match(earth,/aria-pressed=\{liteLayer==="world"\}/);
 assert.match(earth,/liteMode&&liteLayer==="world"\?\[\]:visiblePolicyDocs/);
 assert.match(earth,/Source-neutral geographical connections/);
 const canvasStart=earth.indexOf('className="veto-world-eye__canvas-wrap vel-globe-canvas"');
 const belowGlobe=earth.indexOf('className="vel-briefing-strip"',canvasStart);
 assert.ok(canvasStart>=0&&belowGlobe>canvasStart);
 assert.doesNotMatch(earth.slice(canvasStart,belowGlobe),/VetoEyeGlobeBriefing/);
});
test("V6 uses scoped obsidian and burgundy rather than cold cyan panels; mobile keeps no giant central overlay",()=>{
 const css=read("src/components/charts/veto-eye-v6.css");
 const page=read("src/components/charts/veto-eye-lite.tsx");
 assert.match(css,/--v6-ink:#080A0D/);
 assert.match(css,/--v6-red:#A04E5A/);
 assert.match(css,/data-veto-eye-lite="market-intelligence-v6"/);
 assert.match(css,/\.vel-trader-grid/);
 assert.match(css,/@media\(max-width:610px\)/);
 assert.match(page,/VetoEyeTraderBrief/);
 assert.match(page,/market-intelligence-v6/);
 assert.match(page,/VetoEyeMarketBar/);
 assert.match(page,/onInspect=\{inspectNews\}/);
});


test("official origin is a verified HTTPS host, not the publisher label or URL prefix",()=>{
 assert.equal(isOfficialEyeUrl("https://www.federalreserve.gov/newsevents/"),true);
 assert.equal(isOfficialEyeUrl("https://ecb.europa.eu/press/"),true);
 assert.equal(isOfficialEyeUrl("https://federalreserve.gov.evil.example/story"),false);
 assert.equal(isOfficialEyeUrl("https://federalreserve.gov@evil.example/story"),false);
 assert.equal(isOfficialEyeUrl("http://federalreserve.gov/story"),false);
 assert.equal(isOfficialEyeUrl("invalid"),false);
 const forged=classifyEyePriority(article("FOMC interest rate decision","MACRO","Federal Reserve"),now);
 assert.equal(forged.official,false);
 assert.ok(!forged.reasons.includes("OFFICIAL_SOURCE"));
});
test("crypto exchange hacks remain visible; stale and future items never become fresh priority",()=>{
 const crypto=classifyEyePriority(article("Major crypto exchange hacked after exploit","CRYPTO","Reporter"),now);
 assert.equal(crypto.tag,"SECURITY");
 assert.equal(crypto.level,"FOCUS");
 assert.ok(crypto.reasons.includes("CRYPTO_SECURITY"));
 assert.equal(eyePriorityReason("CRYPTO_SECURITY",true),"Криптобезопасность");
 const old=classifyEyePriority(article("FOMC rate decision","MACRO","Federal Reserve",4*86400000,
   "https://www.federalreserve.gov/newsevents/pressreleases/example.htm"),now);
 assert.equal(old.level,"CONTEXT");
 const future=classifyEyePriority(article("FOMC rate decision","MACRO","Federal Reserve",-600000,
   "https://www.federalreserve.gov/newsevents/pressreleases/example.htm"),now);
 assert.equal(future.level,"CONTEXT");
});

test("unavailable Hyperliquid market never creates selectable invented instruments",()=>{
 const directory=read("src/components/charts/veto-eye-market-lens.tsx");
 const brief=read("src/components/charts/veto-eye-trader-brief.tsx");
 const css=read("src/components/charts/veto-eye-v6.css");
 assert.match(directory,/const visibleFeatured=featured;/);
 assert.doesNotMatch(directory,/featured\.length\?featured:EYE_MARKETS/);
 assert.match(directory,/disabled=\{!quote\}/);
 assert.match(directory,/vel-market-unavailable/);
 assert.match(brief,/market\.markets\.length\?Array\.from/);
 assert.match(brief,/vel-trader-unavailable/);
 assert.match(css,/Data-truth empty states/);
});
