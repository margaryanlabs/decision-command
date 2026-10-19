import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {normalizePolicyRss, measureBtcAfterPublication, POLICY_FEEDS} from "../src/domain/world-policy-evidence.ts";

const now=Date.parse("2026-10-19T14:00:00Z");
const when=new Date(now-120*60000).toUTCString();
function feed(title,link,pubDate=when){
  return '<?xml version="1.0"?><rss version="2.0"><channel><item><title><![CDATA['+
    title+']]></title><link>'+link+'</link><pubDate>'+pubDate+'</pubDate></item></channel></rss>';
}
test("official policy RSS accepts only bounded fresh publisher-verified bulletins",()=>{
  const valid=feed("FOMC statement","https://www.federalreserve.gov/newsevents/pressreleases/monetary20261019a.htm");
  const items=normalizePolicyRss(valid,"FED_MONETARY",now);
  assert.equal(items.length,1);
  assert.equal(items[0].publisherCity,"Washington, D.C.");
  assert.equal(items[0].category,"monetary_policy");
  assert.equal(items[0].publishedAt,now-120*60000);
  assert.equal(normalizePolicyRss(feed("fake","https://evil.example.com/story"),"FED_MONETARY",now).length,0);
  assert.equal(normalizePolicyRss(feed("future","https://www.federalreserve.gov/feeds/press_monetary.xml",new Date(now+86400000).toUTCString()),"FED_MONETARY",now).length,0);
  assert.equal(normalizePolicyRss(feed("old","https://www.federalreserve.gov/feeds/press_monetary.xml",new Date(now-60*86400000).toUTCString()),"FED_MONETARY",now).length,0);
  assert.equal(normalizePolicyRss("", "FED_MONETARY",now).length,0);
});
test("EU sanctions guidance is correctly named and does not claim new sanctions enacted",()=>{
  const r=normalizePolicyRss(feed("Updated bank sanctions FAQ","https://finance.ec.europa.eu/node/1296"),"EU_SANCTIONS_GUIDANCE",now);
  assert.equal(r.length,1);
  assert.equal(r[0].publisherCity,"Brussels");
  assert.equal(r[0].category,"sanctions_guidance");
  assert.ok(POLICY_FEEDS.some(x=>x.source==="EU_SANCTIONS_GUIDANCE"));
});
test("BTC +60-minute reaction uses verified price points only, never a causal inference",()=>{
  const eventAt=now-180*60000;
  const priceRows=[
    [eventAt,0,0,0,"100000"],
    [eventAt+60*60000,0,0,0,"101250"],
  ];
  const reaction=measureBtcAfterPublication(eventAt,priceRows,now);
  assert.equal(reaction.status,"OBSERVED");
  if(reaction.status==="OBSERVED"){
    assert.ok(Math.abs(reaction.changePct - 1.25) < 1e-9);
    assert.equal(reaction.windowMinutes,60);
    assert.equal(reaction.basis,"publishedAt");
  }
  assert.equal(measureBtcAfterPublication(eventAt,[],now).status,"NOT_MEASURED");
  assert.equal(measureBtcAfterPublication(eventAt,[[eventAt,0,0,0,0]],now).status,"NOT_MEASURED");
  assert.equal(measureBtcAfterPublication(now-30*60000,priceRows,now).status,"NOT_MEASURED");
  assert.equal(measureBtcAfterPublication(eventAt,[...priceRows.slice(0,1)],now).status,"NOT_MEASURED");
});
test("VETO Eye publisher anchors and measurement are labeled, never trade admission",()=>{
  const root=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
  const panel=root("src/components/world/world-policy-desk.tsx");
  const globe=root("src/components/world/veto-world-eye.tsx");
  const server=root("src/components/world/policy-news.functions.ts");
  assert.match(panel,/onClick=\{\(\)=>\{void measure\(\);\}\}/);
  assert.match(panel,/getMeasuredPolicyReaction\(\{data:\{eventId:id\}\}\)/);
  assert.match(panel,/not evidence of causation/);
  assert.match(panel,/not where an incident or market effect occurred/);
  assert.match(globe,/<WorldPolicyDesk ru=\{ru\}/);
  assert.match(globe,/publisherLon/);
  assert.match(globe,/PUBLISHER/);
  assert.match(server,/createServerFn\(\{method:"GET"\}\)/);
  assert.match(server,/snapshot\.publications\.find\(e=>e\.id===data\.eventId\)/);
  assert.match(server,/symbol","BTCUSDT"/);
  assert.doesNotMatch(server,/tradeExecution|sendOrder|setKillSwitch/);
});
