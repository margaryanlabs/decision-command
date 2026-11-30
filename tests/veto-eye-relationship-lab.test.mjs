import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {
  buildEyeCrossMarketRelationship,
  verifyEyeCrossMarketRelationship,
  emptyEyeCrossMarketRelationship
} from "../src/domain/eye-cross-market-relationship.ts";

const H=3600000;
const now=Date.parse("2026-11-23T09:37:00Z");
const lastOpen=Math.floor(now/H)*H-H;
function candles(pattern=(i,r)=>r,base=50000){
  let price=base;
  return Array.from({length:172},(_,i)=>{
    const t=lastOpen-(171-i)*H;
    if(i>0){
      const ret=0.001*Math.sin(i*0.35)+0.0005*Math.cos(i*0.13);
      price*=Math.exp(pattern(i,ret));
    }
    return {t,T:t+H-1,o:String(price),h:String(price*1.001),
      l:String(price*0.999),c:String(price),v:"3"};
  });
}
const A=()=>candles();
const correlated=()=>candles((i,r)=>r,2500);
const reverse=()=>candles((i,r)=>-r,2500);
const relationship=(left=A(),right=correlated())=>
  buildEyeCrossMarketRelationship(left,right,"BTC","ETH",now);

test("Aligned closed hourly returns yield measured positive correlation without price-level correlation",()=>{
  const observed=relationship();
  assert.equal(observed.status,"OBSERVED");
  assert.equal(observed.source,"Hyperliquid");
  assert.equal(observed.instrumentType,"PERPETUAL");
  assert.equal(observed.lastAlignedCloseAt,lastOpen+H-1);
  assert.equal(observed.windows.recent24h.samples,24);
  assert.equal(observed.windows.previous24h.samples,24);
  assert.equal(observed.windows.sevenDays.samples,168);
  assert.ok(observed.windows.recent24h.correlation>0.999999);
  assert.ok(observed.windows.previous24h.correlation>0.999999);
  assert.ok(observed.windows.sevenDays.correlation>0.999999);
  assert.ok(Math.abs(observed.difference24h)<1e-9);
  assert.deepEqual(verifyEyeCrossMarketRelationship(observed,"BTC","ETH",now),observed);
});

test("Opposite hourly returns have negative correlation even if both price levels are positive",()=>{
  const observed=relationship(A(),reverse());
  assert.equal(observed.windows.recent24h.status,"MEASURED");
  assert.ok(observed.windows.recent24h.correlation<-.99999);
});

test("Last 24h can invert relationship vs previous 24h without pretending causal shift",()=>{
  const oppositeThenPositive=candles((i,r)=>i>147?r:-r,2500);
  const observed=relationship(A(),oppositeThenPositive);
  assert.equal(observed.status,"OBSERVED");
  assert.ok(observed.windows.recent24h.correlation>0.99);
  assert.ok(observed.windows.previous24h.correlation<-.99);
  assert.ok(observed.difference24h>1.9);
  assert.ok(observed.windows.sevenDays.correlation!==null);
});

test("Time gaps reject multi-day windows instead of calculating over missing bars",()=>{
  const broken=correlated().filter(v=>v.t!==lastOpen-31*H);
  const observed=relationship(A(),broken);
  assert.equal(observed.status,"PARTIAL");
  assert.equal(observed.windows.recent24h.status,"MEASURED");
  assert.equal(observed.windows.previous24h.status,"INSUFFICIENT_HISTORY");
  assert.equal(observed.windows.sevenDays.status,"INSUFFICIENT_HISTORY");
  assert.equal(observed.difference24h,null);
});

test("Missing latest aligned hours or malformed, duplicate and future bars fail closed",()=>{
  const initial=A();
  assert.equal(relationship(initial,correlated().filter(v=>v.t<lastOpen-4*H)).status,"UNAVAILABLE");
  assert.equal(relationship([...initial,initial[0]],correlated()).status,"UNAVAILABLE");
  assert.equal(relationship([{...initial[0],t:initial[0].t+60000,T:initial[0].T+60000},...initial.slice(1)],correlated()).status,"UNAVAILABLE");
  assert.equal(relationship([{...initial[0],h:"0"},...initial.slice(1)],correlated()).status,"UNAVAILABLE");
  assert.equal(relationship([{...initial[0],t:now+H},...initial],correlated()).status,"UNAVAILABLE");
  assert.equal(buildEyeCrossMarketRelationship(initial,correlated(),"BTC","BTC",now).status,"UNAVAILABLE");
});

test("Current open 1h candle is ignored rather than used as measured return",()=>{
  const a=A(),b=correlated();
  const openT=lastOpen+H;
  const append={...a.at(-1),t:openT,T:openT+H-1};
  const observed=relationship([...a,append],[...b,append]);
  assert.equal(observed.status,"OBSERVED");
  assert.equal(observed.lastAlignedCloseAt,lastOpen+H-1);
});

test("Zero variance produces undefined coefficient, not a fabricated zero",()=>{
  const flat=candles(()=>0,2500);
  const observed=relationship(A(),flat);
  assert.equal(observed.status,"OBSERVED");
  assert.equal(observed.windows.recent24h.status,"ZERO_VARIANCE");
  assert.equal(observed.windows.recent24h.correlation,null);
  assert.equal(observed.difference24h,null);
});

test("Browser verification rejects stale, forged and mismatched correlation",()=>{
  const real=relationship();
  assert.equal(verifyEyeCrossMarketRelationship(real,"ETH","BTC",now),null);
  assert.equal(verifyEyeCrossMarketRelationship(real,"BTC","ETH",now+5*60000),null);
  assert.equal(verifyEyeCrossMarketRelationship({...real,windows:{...real.windows,
    recent24h:{...real.windows.recent24h,correlation:9}}},"BTC","ETH",now),null);
  assert.equal(verifyEyeCrossMarketRelationship({...real,difference24h:0.5},"BTC","ETH",now),null);
  assert.equal(verifyEyeCrossMarketRelationship({...real,windows:{...real.windows,
    recent24h:{...real.windows.recent24h,samples:3}}},"BTC","ETH",now),null);
  assert.equal(verifyEyeCrossMarketRelationship(
    emptyEyeCrossMarketRelationship("BTC","ETH"),"BTC","ETH",now)?.status,"UNAVAILABLE");
});

test("Read-only relationship route and premium UI are linked without order execution",()=>{
  const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
  const route=read("src/routes/api.eye-cross-market-relationship.tsx");
  const provider=read("src/lib/eye-cross-market-relationship.server.ts");
  const ui=read("src/components/charts/veto-eye-relationship-lab.tsx");
  const pulse=read("src/components/charts/veto-eye-market-pulse.tsx");
  const css=read("src/components/charts/veto-eye-relationship-lab.css");
  assert.match(route,/INVALID_RELATION_PAIR/);
  assert.match(route,/readEyeCrossMarketRelationship/);
  assert.match(provider,/getEyeLiteMarketReport/);
  assert.match(provider,/interval:"1h"/);
  assert.match(provider,/Promise\.all/);
  assert.match(ui,/verifyEyeCrossMarketRelationship/);
  assert.match(ui,/Pearson r/);
  assert.match(ui,/select id="vel-rel-peer"/);
  assert.match(ui,/vel-rel-link-graph/);
  assert.match(css,/vel-rel-link-graph/);
  assert.match(pulse,/VetoEyeRelationshipLab/);
  assert.match(pulse,/market\.markets\.filter/);
  assert.match(css,/@media\(max-width:580px\)/);
  assert.doesNotMatch(route+provider+ui,/sendOrder|placeOrder|apiKey|secretKey|SUPABASE_SERVICE_ROLE/);
});

test("Receipt cannot contain a candle closed after receipt or inconsistent sample totals",()=>{
  const real=relationship();
  assert.equal(verifyEyeCrossMarketRelationship({...real,observedAt:real.lastAlignedCloseAt-1},"BTC","ETH",real.lastAlignedCloseAt+1000),null);
  assert.equal(verifyEyeCrossMarketRelationship({...real,windows:{...real.windows,sevenDays:{hours:168,status:"INSUFFICIENT_HISTORY",samples:20,correlation:null}}},"BTC","ETH",now),null);
});

test("Hourly lead/lag uses fixed offsets and identical 48 base observations",()=>{
  const ret=i=>0.001*Math.sin(i*1.7)+0.0005*Math.cos(i*.91);
  const a=candles(i=>ret(i)),b=candles(i=>ret(i-1),2500);
  const result=relationship(a,b);
  assert.deepEqual(result.lagResearch.points.map(p=>p.lagHours),[-1,0,1]);
  assert.ok(result.lagResearch.points.every(p=>p.samples===48));
  assert.ok(result.lagResearch.points[2].correlation>.99999);
  assert.deepEqual(verifyEyeCrossMarketRelationship(result,"BTC","ETH",now),result);
  const forged={...result,lagResearch:{...result.lagResearch,points:result.lagResearch.points.map(p=>({...p,samples:3}))}};
  assert.equal(verifyEyeCrossMarketRelationship(forged,"BTC","ETH",now),null);
  const short=relationship(a.slice(-40),b.slice(-40));
  assert.equal(short.lagResearch,undefined);
});
