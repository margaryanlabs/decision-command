import assert from "node:assert/strict";
import { test } from "node:test";
import {
  CFG, atr, openTrade, manage, closeTrade, signal, isClosedBar,
} from "./engine.ts";
import {
  STRATEGIES, ema, rsi, adx, diagnostics, strategySignal,
} from "./strategies.ts";
import {
  createSession, compareStrategies, stats, tick,
} from "./session.ts";

const HOUR=3_600_000;
const start=Math.floor(Date.now()/HOUR)*HOUR;
function history(coin="BTC", count=160, slope=.001, wave=.016){
  const bars=[];let last=100;
  for(let i=0;i<count;i++){
    const t=start-(count-i)*HOUR;
    const open=last;
    const close=Math.max(1,100*(1+slope*i+wave*Math.sin(i/5)));
    bars.push({coin,t,T:t+HOUR-1,o:open,
      h:Math.max(open,close)*1.002,l:Math.min(open,close)*.998,c:close,
      v:20+15*Math.abs(Math.sin(i/6))});
    last=close;
  }
  return bars;
}
const both=()=>({BTC:history("BTC"),ETH:history("ETH",160,-.0005,.019)});

test("nine real, distinct strategy identities with no future-dependent promises",()=>{
  assert.equal(STRATEGIES.length,9);
  assert.equal(new Set(STRATEGIES.map(s=>s.id)).size,9);
  assert.ok(STRATEGIES.some(s=>s.id==="AUTO_REGIME"));
  assert.ok(STRATEGIES.some(s=>s.id==="BOLLINGER_REVERSION"));
});
test("indicators are point-in-time deterministic and handle constant ranges",()=>{
  assert.equal(ema([1,2,3,4,5],3),4);
  assert.equal(rsi([10,10,10,10,10],2),50);
  assert.equal(rsi([10,11,12,13],2),100);
  assert.ok(atr(history("BTC"),14)>0);
  const trend=adx(history("BTC"));
  assert.ok(trend?.value!==undefined&&trend.value>=0&&trend.value<=100);
});
test("out-of-order or gapped evidence never emits a confident entry",()=>{
  const bars=history("BTC");
  const gapped=bars.map((b,i)=>i===90?{...b,t:b.t+10000,T:b.T+10000}:b);
  assert.equal(diagnostics(gapped).quality,"GAPPED");
  for(const model of STRATEGIES){
    assert.equal(strategySignal(gapped,model.id),null,model.id);
  }
});
test("model signals always attach the selected hypothesis, verified coin and closed candle",()=>{
  const bars=history("BTC");
  assert.ok(bars.every(b=>isClosedBar(b,Date.now())));
  for(const model of STRATEGIES){
    const result=signal(bars,model.id);
    if(result){
      assert.equal(result.strategy,model.id);
      assert.equal(result.coin,"BTC");
      assert.equal(result.confirmedAt,bars.at(-1).T);
      assert.ok(result.atr>0);
      assert.ok(result.reason.includes(result.model));
    }
  }
});
test("configured risk and cost ceiling remains 0.5% for every new position",()=>{
  assert.equal(CFG.risk,.005);
  assert.equal(CFG.fee,.00045);
  assert.equal(CFG.slip,.0002);
  const input=history("BTC",2);
  const next={...input[1],t:start,T:start+HOUR-1};
  const setup={coin:"BTC",side:"LONG",atr:1.5,
    confirmedAt:start-1,reason:"confirmed",strategy:"EMA_TREND",
    model:"EMA_TREND",regime:"TREND_UP"};
  const trade=openTrade(setup,next,1000,"LIVE",true);
  assert.ok(trade);
  assert.ok(trade.riskUsd<=5.000001);
  assert.equal(trade.strategyId,"EMA_TREND");
  assert.ok(trade.feesPaid>0);
});
test("warmup stop extends on first touch; second stop closes at a loss",()=>{
  const t=start+HOUR;
  const entry={coin:"BTC",t,T:t+HOUR-1,o:100,h:100,l:100,c:100,v:20};
  const setup={coin:"BTC",side:"LONG",atr:2,confirmedAt:t-1,
    reason:"test",strategy:"EMA_TREND",model:"EMA_TREND",regime:"TREND_UP"};
  const opened=openTrade(setup,entry,1000,"LIVE",true);
  assert.ok(opened);
  const first=manage(opened,{...entry,h:102,l:opened.stop-.2,c:100});
  assert.equal(first.status,"OPEN");
  assert.equal(first.warmupExtended,true);
  const second=manage(first,{...entry,t:t+HOUR,T:t+2*HOUR-1,
    h:100,l:first.stop-1,c:first.stop-1});
  assert.equal(second.status,"CLOSED");
  assert.ok(second.pnl<0);
});
test("no optimistic stop-fill when bar opens through protective stop",()=>{
  const t=start+HOUR;
  const entry={coin:"BTC",t,T:t+HOUR-1,o:100,h:100,l:100,c:100,v:20};
  const setup={coin:"BTC",side:"LONG",atr:2,confirmedAt:t-1,
    reason:"test",strategy:"EMA_TREND",model:"EMA_TREND",regime:"TREND_UP"};
  const opened=openTrade(setup,entry,1000,"BACKTEST",false);
  assert.ok(opened);
  const stopped=manage(opened,{...entry,
    t:t+HOUR,T:t+2*HOUR-1,o:opened.stop-3,
    h:opened.stop-2,l:opened.stop-4,c:opened.stop-3});
  assert.equal(stopped.status,"CLOSED");
  assert.ok((stopped.exit??Infinity)<opened.stop);
});
test("nine-strategy historical matrix never discards losing trades",()=>{
  const data=both();
  const reports=compareStrategies(data,Date.now());
  assert.equal(reports.length,9);
  for(const item of reports){
    assert.equal(item.train.count+item.validation.count,item.all.count);
    assert.equal(item.all.wins+item.all.losses,item.all.count);
    assert.ok(item.maxDrawdownPct>=0);
    if(item.all.count===0)assert.equal(item.expectancyR,null);
  }
});
test("selected session and research matrix persist separately from live capital",()=>{
  const now=Date.now();
  const data=both();
  const session=createSession(data,"unit-paper-demo",now,"RSI2_PULLBACK");
  assert.equal(session.strategy,"RSI2_PULLBACK");
  assert.equal(session.research?.length,9);
  assert.equal(session.initialEquity,1000);
  assert.equal(session.equity,1000);
  assert.equal(session.closedLive,0);
  assert.equal(session.liveTrades.length,0);
  const observed=stats(session.historicalTrades);
  assert.ok(observed.count<=7);
});
test("new-bar processing is idempotent, preserving all closed fills",()=>{
  const now=Date.now();
  const session=createSession(both(),"dedup-paper-demo",now,"AUTO_REGIME");
  const bar={...history("BTC",1)[0],
    t:start,T:start+HOUR-1};
  const future=now+HOUR+1000;
  const updated=tick(session,{BTC:[bar]},future);
  assert.ok(updated.lastBar.BTC>=session.lastBar.BTC);
  const duplicated=tick(updated,{BTC:[bar]},future+1000);
  assert.equal(duplicated,updated);
});

test("partial take-profit and same-bar break-even collision are resolved conservatively",()=>{
  const t=start+HOUR;
  const entry={coin:"BTC",t,T:t+HOUR-1,o:100,h:100,l:100,c:100,v:20};
  const setup={coin:"BTC",side:"LONG",atr:2,confirmedAt:t-1,
    reason:"confirmed",strategy:"EMA_TREND",model:"EMA_TREND",regime:"TREND_UP"};
  const opened=openTrade(setup,entry,1000,"BACKTEST",false);
  assert.ok(opened);
  const collision=manage(opened,{...entry,t:t+HOUR,T:t+2*HOUR-1,
    o:opened.entry,h:opened.tp2+1,l:opened.entry-.1,c:opened.tp2+.5});
  assert.equal(collision.status,"CLOSED");
  assert.equal(collision.closeReason,"TP1_BE_AMBIGUOUS");
  assert.equal(collision.tp1Done,true);
  assert.equal(collision.tp2Done,false);
});
test("public mark can update unrealized LIVE equity without duplicating a closed candle",()=>{
  const at=Date.now();
  const initial=createSession(both(),"mark-test",at,"SWING_BREAKOUT");
  const marked=tick(initial,{},at+1000,{
    BTC:{price:initial.lastPrice.BTC*1.0001,observedAt:at+1000},
    ETH:{price:initial.lastPrice.ETH*1.0001,observedAt:at+1000},
  });
  assert.equal(marked.lastBar.BTC,initial.lastBar.BTC);
  assert.equal(marked.liveTrades.length,0);
  assert.ok(marked.lastQuoteAt>=at);
  const duplicate=tick(marked,{},at+1001,{
    BTC:{price:marked.lastPrice.BTC,observedAt:at+1000},
    ETH:{price:marked.lastPrice.ETH,observedAt:at+1000},
  });
  assert.equal(duplicate,marked);
});
