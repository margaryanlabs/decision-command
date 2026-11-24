import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {normalizeEyeMacroCalendar,verifyEyeMacroCalendar} from "../src/domain/eye-macro-calendar.ts";
import {normalizeEyeMacroStatistics,verifyEyeMacroStatistics,
  EYE_MACRO_SERIES_IDS} from "../src/domain/eye-macro-statistics.ts";
import {verifyEyeOfficialMacroDesk} from "../src/domain/eye-official-macro.ts";
import {normalizeEyeRss} from "../src/domain/eye-lite-rss.ts";
import {eyeTopic} from "../src/domain/eye-lite-context.ts";

const now=Date.parse("2026-11-23T03:40:00Z");
const ics=[
  "BEGIN:VCALENDAR","VERSION:2.0",
  "BEGIN:VEVENT","UID:bls-cpi-dec","DTSTART;TZID=America/New_York:20261210T083000",
  "SUMMARY:Consumer Price Index","END:VEVENT",
  "BEGIN:VEVENT","UID:bls-jobs","DTSTART;TZID=America/New_York:20261204T083000",
  "SUMMARY:Employment Situation","END:VEVENT",
  "BEGIN:VEVENT","UID:bls-ppi","DTSTART:20261215T133000Z",
  "SUMMARY:Producer Price Index","END:VEVENT",
  "BEGIN:VEVENT","UID:ignored","DTSTART;TZID=America/New_York:20261210T083000",
  "SUMMARY:Compensation Research","END:VEVENT","END:VCALENDAR"
].join("\r\n");
const sample=(seriesID,entries)=>({
  seriesID,data:entries.map(([period,value])=>({
    year:period.slice(0,4),period:"M"+period.slice(5),value:String(value)
  }))
});
const data={
  status:"REQUEST_SUCCEEDED",
  Results:{series:[
    sample("CUUR0000SA0",[["2026-10",340],["2025-10",330],["2026-09",338]]),
    sample("LNS14000000",[["2026-10",4.2],["2026-09",4.1]]),
    sample("CES0000000001",[["2026-10",161000],["2026-09",160850]])
  ]}
};
const metric=(s,id)=>s.metrics.find(x=>x.id===id);

test("Official calendar retains BLS iCalendar schedule and EST → UTC",()=>{
  const cal=normalizeEyeMacroCalendar(ics,now);
  assert.equal(cal.source,"BLS_ICAL");
  assert.equal(cal.state,"READY");
  assert.equal(cal.releases.length,3);
  assert.equal(cal.releases[0].kind,"EMPLOYMENT");
  assert.equal(cal.releases[0].scheduledAt,Date.parse("2026-12-04T13:30:00Z"));
  assert.equal(cal.releases[1].scheduledAt,Date.parse("2026-12-10T13:30:00Z"));
  assert.equal(cal.releases[2].kind,"PPI");
  assert.equal(cal.releases[2].scheduledAt,Date.parse("2026-12-15T13:30:00Z"));
  assert.ok(cal.releases.every(r=>r.timeBasis==="BLS_CALENDAR"));
  assert.ok(cal.releases.every(r=>r.state==="UPCOMING"));
  assert.deepEqual(verifyEyeMacroCalendar(cal,now),cal);
});

test("Live BLS US-Eastern calendar timezone is parsed without guessing UTC",()=>{
  const actual=[
    "BEGIN:VCALENDAR","BEGIN:VEVENT",
    "DTSTART;TZID=US-Eastern:20261210T083000",
    "SUMMARY:Consumer Price Index","END:VEVENT","END:VCALENDAR"
  ].join("\n");
  const calendar=normalizeEyeMacroCalendar(actual,now);
  assert.equal(calendar.state,"READY");
  assert.equal(calendar.releases[0].scheduledAt,Date.parse("2026-12-10T13:30:00Z"));
});

test("Calendar respects EDT and does not assume 8:30 eastern for undated or unsupported entries",()=>{
  const summer=[
    "BEGIN:VCALENDAR",
    "BEGIN:VEVENT","DTSTART;TZID=America/New_York:20260709T083000",
    "SUMMARY:Consumer Price Index","END:VEVENT",
    "BEGIN:VEVENT","DTSTART:20261210","SUMMARY:Employment Situation","END:VEVENT",
    "BEGIN:VEVENT","DTSTART;TZID=Unknown/Zone:20261214T083000",
    "SUMMARY:Consumer Price Index","END:VEVENT","END:VCALENDAR"
  ].join("\n");
  const julyNow=Date.parse("2026-07-01T00:00:00Z");
  const cal=normalizeEyeMacroCalendar(summer,julyNow);
  assert.equal(cal.releases.length,1);
  assert.equal(cal.releases[0].scheduledAt,Date.parse("2026-07-09T12:30:00Z"));
});

test("Invalid, stale, duplicated and client-forged calendar records fail closed",()=>{
  const cal=normalizeEyeMacroCalendar(ics,now);
  assert.equal(normalizeEyeMacroCalendar("<rss></rss>",now).state,"UNAVAILABLE");
  assert.equal(verifyEyeMacroCalendar({...cal,timezone:"Europe/Tbilisi"},now),null);
  assert.equal(verifyEyeMacroCalendar({...cal,releases:[...cal.releases,cal.releases[0]]},now),null);
  assert.equal(verifyEyeMacroCalendar({...cal,releases:cal.releases.map(r=>({...r,scheduledAt:r.scheduledAt+60000}))},now),null);
  assert.equal(verifyEyeMacroCalendar(cal,now+25*60000),null);
});

test("BLS V1 statistics use exact official identifiers with correct units, YoY and monthly deltas",()=>{
  const s=normalizeEyeMacroStatistics(data,now);
  assert.equal(s.source,"BLS_API_V1");
  assert.equal(s.status,"OBSERVED");
  assert.deepEqual(EYE_MACRO_SERIES_IDS,["CUUR0000SA0","LNS14000000","CES0000000001"]);
  assert.ok(Math.abs(metric(s,"CPI_YOY_NSA").value-(100*(340/330-1)))<1e-8);
  assert.equal(metric(s,"CPI_YOY_NSA").adjustment,"NOT_SEASONALLY_ADJUSTED");
  assert.equal(metric(s,"UNEMPLOYMENT_SA").value,4.2);
  assert.ok(Math.abs(metric(s,"UNEMPLOYMENT_SA").comparisonDelta-.1)<1e-8);
  assert.equal(metric(s,"NONFARM_PAYROLL_CHANGE_SA").value,150);
  assert.equal(metric(s,"NONFARM_PAYROLL_CHANGE_SA").unit,"THOUSAND_PERSONS");
  assert.deepEqual(verifyEyeMacroStatistics(s,now),s);
  // BLS official v1 API examples use Results as a one-element array.
  const officialV1=normalizeEyeMacroStatistics({...data,
    Results:[data.Results]},now);
  assert.equal(officialV1.status,"OBSERVED");
  assert.equal(metric(officialV1,"NONFARM_PAYROLL_CHANGE_SA").value,150);
  assert.deepEqual(verifyEyeMacroStatistics(officialV1,now),officialV1);
});

test("Official BLS unavailable month is not zero: latest comparable CPI YoY uses prior valid period",()=>{
  const interrupted={
    status:"REQUEST_SUCCEEDED",
    Results:[{series:[
      sample("CUUR0000SA0",[["2026-10",340],["2026-09",338],
        ["2025-10","-"],["2025-09",331]]),
      sample("LNS14000000",[["2026-10",4.2],["2026-09",4.1]]),
      sample("CES0000000001",[["2026-10",161000],["2026-09",160850]])
    ]}]
  };
  const stats=normalizeEyeMacroStatistics(interrupted,now);
  assert.equal(stats.status,"OBSERVED");
  const cpi=metric(stats,"CPI_YOY_NSA");
  assert.equal(cpi.period,"2026-09");
  assert.ok(Math.abs(cpi.value-(100*(338/331-1)))<1e-8);
  assert.equal(cpi.comparisonValue,331);
  assert.equal(metric(stats,"NONFARM_PAYROLL_CHANGE_SA").value,150);
  assert.deepEqual(verifyEyeMacroStatistics(stats,now),stats);
});

test("Consensus and surprise are unmeasured, not an implied forecast from BLS history",()=>{
  const s=normalizeEyeMacroStatistics(data,now);
  for(const m of s.metrics){
    assert.equal(m.consensus,null);
    assert.equal(m.surprise,null);
    assert.equal(m.consensusStatus,"NO_VERIFIED_PRERELEASE_CONSENSUS");
    assert.equal(m.vintage,"CURRENT_RETRIEVAL_NOT_FIRST_RELEASE");
  }
  const tampered={...s,metrics:s.metrics.map((m,i)=>i===0?{...m,consensus:3}:m)};
  assert.equal(verifyEyeMacroStatistics(tampered,now),null);
  assert.equal(verifyEyeMacroStatistics({...s,metrics:s.metrics.map((m,i)=>
    i===0?{...m,value:3.4}:m)},now),null);
});

test("BLS partial, rejected, duplicate series and mismatched month fail without fabrication",()=>{
  const partial=normalizeEyeMacroStatistics({
    ...data,Results:{series:[data.Results.series[0]]}
  },now);
  assert.equal(partial.status,"PARTIAL");
  assert.equal(partial.metrics.length,1);
  assert.equal(normalizeEyeMacroStatistics({...data,status:"REQUEST_FAILED"},now).status,"UNAVAILABLE");
  assert.equal(normalizeEyeMacroStatistics({
    ...data,Results:{series:[data.Results.series[0],data.Results.series[0]]}
  },now).status,"UNAVAILABLE");
  assert.equal(normalizeEyeMacroStatistics({
    ...data,Results:{series:[
      sample("CUUR0000SA0",[["2026-10",340],["2026-10",341]])
    ]}
  },now).status,"UNAVAILABLE");
  assert.equal(normalizeEyeMacroStatistics({
    ...data,Results:{series:[sample("CUUR0000SA0",[["2026-10",340]])]}
  },now).status,"UNAVAILABLE");
});

test("Calendar and observed data remain independent from publisher release timestamp",()=>{
  const calendar=normalizeEyeMacroCalendar(ics,now);
  const statistics=normalizeEyeMacroStatistics(data,now);
  const envelope={
    source:"US_BLS",fetchedAt:now,calendar,statistics,
    consensusSource:null,consensusStatus:"NO_VERIFIED_PRERELEASE_CONSENSUS"
  };
  assert.deepEqual(verifyEyeOfficialMacroDesk(envelope,now),envelope);
  assert.equal(verifyEyeOfficialMacroDesk({...envelope,consensusSource:"unverified"},now),null);
  assert.equal(verifyEyeOfficialMacroDesk({...envelope,fetchedAt:now-21*60000},now),null);
});

test("Official BLS releases join ordinary news as macro sources with publisher-time provenance",()=>{
  const xml='<rss><channel><item>'+
    '<title>Consumer Price Index: data released</title>'+
    '<link>https://www.bls.gov/news.release/cpi.nr0.htm</link>'+
    '<pubDate>Mon, 23 Nov 2026 03:00:00 GMT</pubDate>'+
    '</item></channel></rss>';
  const articles=normalizeEyeRss(xml,"BLS_CPI",now);
  assert.equal(articles.length,1);
  assert.equal(articles[0].topic,"MACRO");
  assert.equal(articles[0].timestampBasis,"PUBLISHER_PUBLISHED");
  assert.equal(eyeTopic("Employment Situation for October 2026").topic,"MACRO");
  const fake=xml.replace("www.bls.gov","bls-bank.example");
  assert.equal(normalizeEyeRss(fake,"BLS_CPI",now).length,0);
});

test("Real BLS Atom <entry> format, self-closing href and published time normalize",()=>{
  const xml='<feed xmlns="http://www.w3.org/2005/Atom">'+
    '<entry><title>CPI for all items increases 0.4% in October</title>'+
    '<link href="https://www.bls.gov/news.release/archives/cpi_11202026.htm"/>'+
    '<published>2026-11-20T07:55:47.272-05:00</published>'+
    '</entry></feed>';
  const out=normalizeEyeRss(xml,"BLS_CPI",now);
  assert.equal(out.length,1);
  assert.equal(out[0].timestampBasis,"PUBLISHER_PUBLISHED");
  assert.equal(out[0].topic,"MACRO");
  assert.equal(out[0].url,"https://www.bls.gov/news.release/archives/cpi_11202026.htm");
  assert.equal(out[0].publishedAt,Date.parse("2026-11-20T07:55:47.272-05:00"));
  const hostSpoof=xml.replace("www.bls.gov","fake-bls.example");
  assert.equal(normalizeEyeRss(hostSpoof,"BLS_CPI",now).length,0);
});

test("Macro UI is opt-in, source-only, bilingual and cross-linked from Impact Graph",()=>{
  const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
  const page=read("src/components/charts/veto-eye-official-macro.tsx");
  const pulse=read("src/components/charts/veto-eye-market-pulse.tsx");
  const impact=read("src/components/charts/veto-eye-impact-graph.tsx");
  const api=read("src/routes/api.eye-official-macro.tsx");
  const server=read("src/lib/eye-official-macro.server.ts");
  const css=read("src/components/charts/veto-eye-official-macro.css");
  assert.match(page,/verifyEyeOfficialMacroDesk/);
  assert.match(page,/NO_VERIFIED|NOT VERIFIED/);
  assert.match(page,/Latest retrieved BLS series vintage/);
  assert.match(pulse,/VetoEyeOfficialMacro/);
  assert.match(impact,/onExploreMacro/);
  assert.match(server,/api\.bls\.gov\/publicAPI\/v1/);
  assert.match(server,/bls\.ics/);
  assert.match(api,/readEyeOfficialMacroDesk/);
  assert.match(css,/@media\(max-width:580px\)/);
  assert.doesNotMatch(api+server+page,/sendOrder|placeOrder|privateKey|service_role|executeTrading/);
});
