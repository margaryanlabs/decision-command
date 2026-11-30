import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {eyeTopic,eyeTopicLabel,eyeSentimentLabel,captureEyeSource,readEyeSourceReceipts,EYE_SOURCE_REGISTRY} from "../src/domain/eye-lite-context.ts";
import {normalizeEyeRss} from "../src/domain/eye-lite-rss.ts";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");

test("topic association is an explicit research heuristic, never a price forecast",()=>{
  assert.equal(eyeTopic("Fed signals interest rate guidance").topic,"MACRO");
  assert.deepEqual(eyeTopic("bitcoin ETF inflows").assets,["BTC"]);
  assert.deepEqual(eyeTopic("Zcash treasury grant vote").assets,["ZEC"]);
  assert.equal(eyeTopic("Zcash treasury grant vote").topic,"CRYPTO");
  assert.equal(eyeTopic("UK economy grows faster than forecast").topic,"MACRO");
  assert.equal(eyeTopic("landmark opens in New York").topic,"GENERAL");
  assert.deepEqual(eyeTopic("landmark opens in New York").assets,[]);
  assert.equal(eyeTopicLabel("MACRO",true),"Макроэкономика");
  assert.equal(eyeSentimentLabel(12,true),"Экстремальный страх");
  assert.equal(eyeSentimentLabel(52,true),"Нейтрально");
  assert.equal(eyeSentimentLabel(100,false),"Extreme greed");
  assert.equal(eyeSentimentLabel(NaN,true),"Недоступно");
});
test("server adapters use independent public sources, bound size/age, do not impersonate X",()=>{
  const code=read("src/lib/eye-lite-context.server.ts");
  assert.match(code,/api\.gdeltproject\.org\/api\/v2\/doc\/doc/);
  assert.match(code,/api\.bsky\.app\/xrpc\/app\.bsky\.feed\.searchPosts/);
  assert.match(code,/api\.alternative\.me\/fng/);
  assert.match(code,/sourceUrl:"https:\/\/alternative\.me/);
  assert.match(code,/CACHE_MS=4\*60_000/);
  assert.match(code,/AbortSignal\.timeout\(FETCH_TIMEOUT\)/);
  assert.match(code,/x:"NOT_CONNECTED"/);
  assert.doesNotMatch(code,/SUPABASE_SERVICE_ROLE|OPENAI_API_KEY|FAKE_NEWS|Math\.random/);
});
test("Charts route and UX disclose limitations and preserve bilingual sources",()=>{
  const api=read("src/routes/api.eye-lite-context.tsx");
  const ui=read("src/components/charts/veto-eye-lite-context.tsx");
  const main=read("src/components/charts/veto-eye-lite.tsx");
  const css=read("src/components/charts/veto-eye-lite-context.css");
  assert.match(api,/createFileRoute\("\/api\/eye-lite-context"\)/);
  assert.match(ui,/fetch\("\/api\/eye-lite-context"/);
  assert.match(ui,/X\/Twitter not connected/);
  assert.match(ui,/not a forecast/);
  assert.match(ui,/role="img"/);
  assert.match(main,/VetoEyeMarketBar/);
  assert.match(main,/useEyeLiteMarketReport/);
  // Digital asset observations remain in the market tape, not on geographic pins.
  assert.match(main,/<VetoEyeMarketBar\s+report=\{marketReport\}/);
  assert.match(main,/<VetoEyeWorldBrief[^>]*market=\{marketReport\}/);
  const globe=main.match(/<VetoWorldEye\b[\s\S]*?\/>/)?.[0];
  assert.ok(globe,"Global map must remain mounted");
  assert.match(globe,/context=\{liveContext\}/);
  assert.doesNotMatch(globe,/marketReport=/,"Venue quotes must not be shown as geographic evidence");
  assert.match(main,/VetoEyeContextBoard/);
  assert.match(css,/body:has\(\[data-veto-eye-lite\]\) \.veto-appearance-fallback/);
  assert.doesNotMatch(css,/body:has\(\[data-veto-eye-lite\]\) \.veto-appearance-toggle/);
  assert.match(css,/@media\(max-width:680px\)/);
});

test("finance RSS normalizer accepts only fresh, source-owned HTTPS headlines",()=>{
  const now=Date.parse("2026-11-12T11:00:00Z");
  const xml='<rss version="2.0"><channel><item><title><![CDATA[Bitcoin &amp; inflation outlook]]></title><link>https://www.coindesk.com/markets/fresh-headline/</link><pubDate>Thu, 12 Nov 2026 10:00:00 GMT</pubDate></item>'+
  '<item><title>Stolen article</title><link>https://bad.example.com/unsafe</link><pubDate>Thu, 12 Nov 2026 10:00:00 GMT</pubDate></item></channel></rss>';
  const entries=normalizeEyeRss(xml,"COINDESK",now);
  assert.equal(entries.length,1);
  assert.equal(entries[0].source,"CoinDesk");
  assert.equal(entries[0].title,"Bitcoin & inflation outlook");
  assert.equal(entries[0].topic,"MACRO");
  assert.deepEqual(normalizeEyeRss(xml,"FEDERAL_RESERVE",now),[]);
  assert.deepEqual(normalizeEyeRss(xml,"COINDESK",Date.parse("2026-12-12T11:00:00Z")),[]);
});
test("social feed does not expose unmoderated adult promotion as financial context",()=>{
  const code=read("src/lib/eye-lite-context.server.ts");
  assert.match(code,/const blockedSocial=/);
  assert.match(code,/blockedSocial\.test\(body\)/);
  assert.match(code,/authors\.get\(handle\)/);
  assert.match(code,/www\.coindesk\.com\/arc\/outboundfeeds\/rss/);
  assert.match(code,/feeds\.bbci\.co\.uk\/news\/business\/rss/);
  assert.match(code,/www\.federalreserve\.gov\/feeds\/press_all/);
});

test("Source registry captures independent success, empty and failed adapters",async()=>{
  let tick=1000;const clock=()=>++tick;
  const ready=await captureEyeSource("GDELT",async()=>[1,2],x=>x.length,clock);
  const empty=await captureEyeSource("BLS_CPI",async()=>[],x=>x.length,clock);
  const fail=await captureEyeSource("BBC_BUSINESS",async()=>{throw Error("private details");},x=>x.length,clock);
  assert.equal(Object.keys(EYE_SOURCE_REGISTRY).length,13);
  assert.deepEqual([ready.receipt.status,empty.receipt.status,fail.receipt.status],["READY","EMPTY","UNAVAILABLE"]);
  assert.equal(ready.receipt.acceptedCount,2);
  assert.equal(fail.receipt.acceptedCount,null);
  assert.equal(fail.value,null);
  assert.ok(!JSON.stringify(fail).includes("private details"));
  const receipts=[ready.receipt,empty.receipt,fail.receipt];
  assert.deepEqual(readEyeSourceReceipts(receipts,tick),receipts);
  assert.equal(readEyeSourceReceipts([...receipts,ready.receipt],tick).length,0);
  assert.equal(readEyeSourceReceipts([{...ready.receipt,checkedAt:tick+1}],tick).length,0);
  assert.equal(readEyeSourceReceipts([{...ready.receipt,licensing:"APPROVED"}],tick).length,0);
  assert.equal(readEyeSourceReceipts([{...ready.receipt,acceptedCount:0}],tick).length,0);
});
test("Atom updated-only records never masquerade as original publications",()=>{
  const now=Date.parse("2026-11-23T12:00:00Z");
  const xml='<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>CPI revision</title><link href="https://www.bls.gov/news.release/cpi.htm"/><updated>2026-11-23T11:00:00Z</updated></entry></feed>';
  assert.deepEqual(normalizeEyeRss(xml,"BLS_CPI",now),[]);
});
