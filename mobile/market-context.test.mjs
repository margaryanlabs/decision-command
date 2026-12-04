import {test} from "node:test";
import assert from "node:assert/strict";
import {initialMarket,selectMarket,acceptSnapshot,currentSnapshot,clearSnapshots} from "./src/market-context.mjs";
const hour=3600000,at=1764000000000;
function receipt(symbol="BTCUSDT",time=at){
 const end=Math.floor(time/hour)*hour;
 const id="a".repeat(64);
 const bars=Array.from({length:24},(_,i)=>[end-(24-i)*hour,100,103,98,101,10]);
 return {evidence:[{tool:"market",payload:{state:"OBSERVED",context:{instrument:symbol,venue:"binance_us",market_type:"spot",timeframe:"1h",quote:"USDT"},evidence_id:id,observed_ms:end,facts:{close:101,range_low_24h:98,range_high_24h:103},candles:{version:"verified-candles-v1",evidence_id:id,observed_ms:end,bars}}}]};
}
test("market selection and invalid asset",()=>{const s=initialMarket();assert.equal(selectMarket(s,"XAUUSD"),s);assert.equal(selectMarket(s,"ETHUSDT").symbol,"ETHUSDT")});
test("verified snapshot available only for matching selected market",()=>{const s=acceptSnapshot(initialMarket(),"BTCUSDT",receipt());assert.ok(currentSnapshot(s));assert.equal(currentSnapshot(selectMarket(s,"ETHUSDT")),null)});
test("wrong venue and mismatched symbol rejected",()=>{const s=initialMarket(),r=receipt();r.evidence[0].payload.context.venue="other";assert.equal(acceptSnapshot(s,"BTCUSDT",r),s);assert.equal(acceptSnapshot(s,"ETHUSDT",receipt()),s)});
test("invalid candle integrity rejected",()=>{const s=initialMarket(),r=receipt();r.evidence[0].payload.candles.bars[0][2]=90;assert.equal(acceptSnapshot(s,"BTCUSDT",r),s)});
test("older receipt cannot overwrite latest snapshot",()=>{const s=acceptSnapshot(initialMarket(),"BTCUSDT",receipt("BTCUSDT",at+hour));assert.equal(acceptSnapshot(s,"BTCUSDT",receipt()),s)});
test("archive label retained and clearing removes all evidence",()=>{const s=acceptSnapshot(initialMarket(),"BTCUSDT",receipt(),true);assert.equal(currentSnapshot(s).archived,true);assert.equal(currentSnapshot(clearSnapshots(s)),null)});

test("opening historical dialogue never replaces current evidence",()=>{const s=acceptSnapshot(initialMarket(),"BTCUSDT",receipt());assert.equal(acceptSnapshot(s,"BTCUSDT",receipt("BTCUSDT",at+hour),true),s);const archived=acceptSnapshot(initialMarket(),"BTCUSDT",receipt("BTCUSDT",at+hour),true);assert.equal(currentSnapshot(acceptSnapshot(archived,"BTCUSDT",receipt())).archived,false)});
