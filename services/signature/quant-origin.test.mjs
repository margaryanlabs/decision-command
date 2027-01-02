import { test } from "node:test";
import assert from "node:assert/strict";
import { projectBars, quantBars } from "./quant-origin.mjs";
const now=36000000, step=3600000;
const fixture = () => ({
  schema:"veto.quant.v3",environment:"OBSERVATION",execution_authorized:false,
  data:{version:"veto.chart-overlay.v1",execution_authorized:false,status:"LIVE",last_close_ms:now,
    context:{license_mode:"INTERNAL", venue:"binance",asset:"BTC",as_of_ms:now,timeframe:"1h",interval_ms:step},
    candles:[2,1].map(n=>({start_ms:now-n*step,end_ms:now-(n-1)*step,
      received_ms:now,source_id:"fixture"+n,open:1,high:2,low:1,close:1,volume_base:1}))}
});
const coin="BINANCE:USDM:BTCUSDT";
test("Closed observations retain identity, volume and provider time",()=>{
  const result=projectBars(fixture(),coin,"1h",now);
  assert.equal(result.rows[1].T,now-1);
  assert.equal(result.observedAt,now);
  assert.equal(result.rows[1].v,"1");
  assert.equal(result.rows[1].s,coin);
});
test("No substitution for gaps, stale data, replay, spot, inconsistent identity or unsafe responses",()=>{
  for(const change of [
    x=>x.environment="REPLAY",x=>x.execution_authorized=true,x=>x.data.execution_authorized=true,
    x=>x.data.context.license_mode="DELAYED",x=>x.data.context.asset="ETH",x=>x.data.status="DELAYED",
    x=>x.data.context.as_of_ms-=40000,x=>x.data.candles[1].received_ms++,
    x=>x.data.candles[0].end_ms--,x=>x.data.candles[0].source_id="",x=>x.data.candles[1].high=0
  ]) {
    const body=fixture(); change(body);
    assert.throws(()=>projectBars(body,coin,"1h",now));
  }
  assert.throws(()=>projectBars(fixture(),"BINANCE:SPOT:BTCUSDT","1h",now));
});
test("Only fixed chart paths reach the origin. Never forward client credentials or follow redirects",async t=>{
  const env={EXECUTION_AUTHORIZED:"false",QUANT_ACCESS_ID:"id",QUANT_ACCESS_SECRET:"secret",VETO_QUANT_INTERNAL_TOKEN:"x".repeat(32)};
  const url=new URL("https://test/api/v1/candles?coin="+coin+"&interval=1h");
  let calls=0;
  t.mock.method(globalThis,"fetch",async(target,opts)=>{
    calls++;
    assert.equal(target,"https://quant.vetointelligence.com/v3/chart/binance/BTC?timeframe=1h");
    assert.equal(opts.redirect,"manual");
    assert.deepEqual(Object.keys(opts.headers).sort(),["Authorization","CF-Access-Client-Id","CF-Access-Client-Secret"]);
    return new Response(null,{status:302});
  });
  assert.equal(await quantBars(new URL(url+"&host=evil.test"),env),null);
  assert.equal(await quantBars(url,{...env,EXECUTION_AUTHORIZED:"true"}),null);
  assert.equal(await quantBars(url,{...env,QUANT_ACCESS_ID:""}),null);
  await assert.rejects(quantBars(url,env),/origin/);
  assert.equal(calls,1);
});
