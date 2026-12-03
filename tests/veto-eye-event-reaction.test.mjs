import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {measureEyeEventStudy,verifyEyeEventStudy} from "../src/domain/eye-event-reaction.ts";
import {normalizeEyeRss} from "../src/domain/eye-lite-rss.ts";

const MIN=60000;
const eventAt=Date.parse("2026-11-23T02:00:25Z");
const now=Date.parse("2026-11-23T04:30:00Z");
const base=Math.floor(eventAt/MIN)*MIN-MIN;
const makeBar=(t,i)=>({
  t,T:t+MIN-1,o:String(50000+i),h:String(50002+i),
  l:String(49998+i),c:String(50000+i),v:"1"
});
const full=()=>Array.from({length:121},(_,i)=>makeBar(base-60*MIN+i*MIN,i));
const study=(raw=full(),basis="PUBLISHER_PUBLISHED",time=now)=>
  measureEyeEventStudy(raw,"BTC","https://www.example.org/release",eventAt,basis,time);

test("Event study measures closed 1m 15/60-minute before/after windows",()=>{
  const result=study();
  assert.equal(result.status,"OBSERVED");
  assert.equal(result.source,"Hyperliquid");
  assert.equal(result.timestampBasis,"PUBLISHER_PUBLISHED");
  assert.equal(result.windows.length,2);
  assert.equal(result.windows[0].minutes,15);
  assert.equal(result.windows[1].minutes,60);
  assert.equal(result.windows[0].status,"COMPLETE");
  assert.equal(result.windows[1].status,"COMPLETE");
  assert.ok(result.windows[0].beforePct>0);
  assert.ok(result.windows[0].afterPct>0);
  assert.equal(result.windows[1].anchorCloseAt,base+MIN-1);
  assert.equal(result.windows[1].beforeCloseAt,base-60*MIN+MIN-1);
  assert.equal(result.windows[1].afterCloseAt,base+60*MIN+MIN-1);
  assert.deepEqual(verifyEyeEventStudy(result,"BTC","https://www.example.org/release",now),result);
});

test("Before-only observation becomes PARTIAL; future candles never count",()=>{
  const shortlyAfter=eventAt+25*MIN;
  const candles=full().filter(x=>x.T<=shortlyAfter);
  const result=study(candles,"PUBLISHER_PUBLISHED",shortlyAfter);
  assert.equal(result.status,"PARTIAL");
  assert.equal(result.windows[0].status,"COMPLETE");
  assert.equal(result.windows[1].status,"PARTIAL");
  assert.equal(result.windows[1].beforePct!==null,true);
  assert.equal(result.windows[1].afterPct,null);
  assert.equal(result.windows[1].afterCloseAt,null);
});

test("Minute gaps prevent false complete reaction, without fabricating fills",()=>{
  const withGap=full().filter(bar=>bar.t!==base+10*MIN);
  const result=study(withGap);
  assert.equal(result.status,"PARTIAL");
  assert.equal(result.windows[0].afterPct,null);
  assert.equal(result.windows[1].afterPct,null);
  assert.equal(result.windows[0].beforePct!==null,true);
});

test("Malformed, duplicate, future and incomplete source rows fail closed",()=>{
  const bars=full();
  assert.equal(study([...bars,bars[0]]).status,"NOT_MEASURED");
  assert.equal(study([{...bars[1],h:"0"},...bars.slice(1)]).status,"NOT_MEASURED");
  assert.equal(study([...bars,{...bars[0],t:now+MIN}]).status,"NOT_MEASURED");
  assert.equal(study(bars,"PUBLISHER_PUBLISHED",eventAt-MIN).status,"NOT_MEASURED");
  assert.equal(study([]).status,"NOT_MEASURED");
  const blank=study([]);
  assert.equal(verifyEyeEventStudy(blank,"BTC",blank.eventId,now,eventAt,"PUBLISHER_PUBLISHED")?.status,"NOT_MEASURED");
  assert.equal(verifyEyeEventStudy({...blank,windows:study().windows},"BTC",blank.eventId,now),null);
});

test("GDELT index first-seen provenance is preserved and not promoted to publication",()=>{
  const indexed=study(full(),"INDEX_FIRST_SEEN");
  assert.equal(indexed.timestampBasis,"INDEX_FIRST_SEEN");
  assert.equal(indexed.status,"OBSERVED");
  assert.equal(verifyEyeEventStudy({...indexed,timestampBasis:"PUBLISHED_CONFIRMED"},"BTC",indexed.eventId,now),null);
});

test("RSS retains publisher timestamp provenance",()=>{
  const xml='<rss><channel><item><title>Bitcoin context</title>'+
    '<link>https://www.coindesk.com/markets/bitcoin-context</link>'+
    '<pubDate>Mon, 23 Nov 2026 02:00:00 GMT</pubDate></item></channel></rss>';
  const headlines=normalizeEyeRss(xml,"COINDESK",now);
  assert.equal(headlines.length,1);
  assert.equal(headlines[0].timestampBasis,"PUBLISHER_PUBLISHED");
  assert.equal(headlines[0].publishedAt,Date.parse("2026-11-23T02:00:00Z"));
});

test("Event result rejects mismatched asset, event ID or stale data",()=>{
  const result=study();
  assert.equal(verifyEyeEventStudy(result,"ETH",result.eventId,now),null);
  assert.equal(verifyEyeEventStudy(result,"BTC","other-url",now),null);
  assert.equal(verifyEyeEventStudy(result,"BTC",result.eventId,now,eventAt+MIN),null);
  assert.equal(verifyEyeEventStudy(result,"BTC",result.eventId,now,eventAt,"INDEX_FIRST_SEEN"),null);
  assert.equal(verifyEyeEventStudy(result,"BTC",result.eventId,now+5*MIN),null);
  assert.equal(verifyEyeEventStudy({...result,observedAt:now+2*MIN},"BTC",result.eventId,now),null);
});

test("UI and server route are on-demand, source-bound and read-only",()=>{
  const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
  const server=read("src/lib/eye-event-reaction.server.ts");
  const route=read("src/routes/api.eye-event-reaction.tsx");
  const ui=read("src/components/charts/veto-eye-event-response.tsx");
  const pulse=read("src/components/charts/veto-eye-market-pulse.tsx");
  const source=read("src/lib/eye-lite-context.server.ts");
  assert.match(server,/context\.news\.find/);
  assert.match(server,/getEyeLiteMarketReport/);
  assert.match(server,/interval:"1m"/);
  assert.match(route,/INVALID_EVENT_STUDY_REQUEST/);
  assert.match(pulse,/VetoEyeEventResponse/);
  assert.match(ui,/Measure|Измерить/);
  assert.match(source,/PUBLISHER_PUBLISHED/);
  assert.match(source,/INDEX_FIRST_SEEN/);
  assert.doesNotMatch(server+route+ui,/placeOrder|sendOrder|privateKey|service_role/);
});

test("Event verifier rejects incorrect window anchors and endpoints after observation",()=>{
  const result=study();
  const verify=x=>verifyEyeEventStudy(x,"BTC",result.eventId,now);
  for(const key of ["anchorCloseAt","beforeCloseAt","afterCloseAt"]){
    const windows=result.windows.map((w,i)=>i===0?{...w,[key]:w[key]-MIN}:w);
    assert.equal(verify({...result,windows}),null);
  }
  const early=eventAt+25*MIN;
  assert.equal(verifyEyeEventStudy({...result,observedAt:early},"BTC",result.eventId,early),null);
  // A recent observation receipt cannot claim a candle closed after that receipt.
  const lateReceipt=result.windows[1].afterCloseAt-1;
  assert.equal(verifyEyeEventStudy({...result,observedAt:lateReceipt},"BTC",result.eventId,lateReceipt+MIN),null);
});


test("Event receipt rejects impossible returns, invalid clocks and observations preceding the source",()=>{
 const result=study(),verify=(x,clock=now)=>verifyEyeEventStudy(x,"BTC",result.eventId,clock);
 for(const key of ["beforePct","afterPct"]){
  const windows=result.windows.map((w,i)=>i===0?{...w,[key]:-100.01}:w);
  assert.equal(verify({...result,windows}),null);
 }
 assert.equal(verify(result,NaN),null);
 assert.equal(verify(result,0),null);
 const before=study(full().filter(x=>x.T<=eventAt));
 assert.equal(before.status,"PARTIAL");
 assert.equal(verify({...before,observedAt:eventAt-1},eventAt),null);
 assert.equal(verify({...result,observedAt:eventAt+49*3600000},eventAt+49*3600000),null);
 assert.deepEqual(verify(result),result);
});
test("Minute bars must be aligned to UTC minute boundaries, including ignored open bars",()=>{
 const bars=full(),offset=bars[0].t+1000;
 assert.equal(study([...bars,makeBar(offset,0)]).status,"NOT_MEASURED");
 assert.equal(study([...bars,makeBar(now-1000,0)]).status,"NOT_MEASURED");
 assert.equal(study([...bars,makeBar(now,0)]).status,"OBSERVED");
});

test("MA and EYE use the same inclusive close finalization boundary",()=>{
 const rows=full(),end=rows.at(-1).T;
 const partial=study(rows,"PUBLISHER_PUBLISHED",end);
 assert.equal(partial.status,"PARTIAL");
 assert.equal(partial.windows[0].status,"COMPLETE");
 assert.equal(partial.windows[1].afterPct,null);
 assert.deepEqual(verifyEyeEventStudy(partial,"BTC",partial.eventId,end),partial);
 const complete=study(rows,"PUBLISHER_PUBLISHED",end+1);
 assert.equal(complete.status,"OBSERVED");
 assert.deepEqual(verifyEyeEventStudy(complete,"BTC",complete.eventId,end+1),complete);
 assert.equal(verifyEyeEventStudy({...complete,observedAt:end},"BTC",complete.eventId,end+1),null);
 assert.equal(verifyEyeEventStudy(complete,"BTC",complete.eventId,end),null);
});
test("Open minute rows are validated and duplicate open timestamps fail closed",()=>{
 const rows=full(),open=makeBar(now,0);
 assert.equal(study([...rows,open]).status,"OBSERVED");
 assert.equal(study([...rows,open,open]).status,"NOT_MEASURED");
 assert.equal(study([...rows,{...open,c:"0"}]).status,"NOT_MEASURED");
 assert.equal(study([...rows,{...open,h:"0"}]).status,"NOT_MEASURED");
 assert.equal(study([...rows,makeBar(now+MIN,0)]).status,"NOT_MEASURED");
});
