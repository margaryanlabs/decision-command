/**
 * VETO Paper Strategy Lab — forward-only, closed 1h bar evidence.
 * Indicators and decisions never consult future observations.
 * These hypotheses are NOT certified profitable strategies.
 */
import type { Bar, Coin, Side } from "./engine.ts";

export const STRATEGIES = [
  { id: "SWING_BREAKOUT", title: "Structure Break", subtitle: "Подтверждённый BOS + EMA", regime: "TREND", tier: "CORE" },
  { id: "EMA_TREND", title: "EMA Trend Rider", subtitle: "EMA 9/21 + ADX", regime: "TREND", tier: "CORE" },
  { id: "DONCHIAN_20", title: "Donchian Channel", subtitle: "20-часовой пробой", regime: "BREAKOUT", tier: "ADVANCED" },
  { id: "MACD_MOMENTUM", title: "MACD Momentum", subtitle: "12/26/9 + подтверждение", regime: "TREND", tier: "CORE" },
  { id: "ADX_TREND", title: "ADX Trend Filter", subtitle: "ADX14 + DI + EMA", regime: "TREND", tier: "ADVANCED" },
  { id: "BOLLINGER_REVERSION", title: "Bollinger Reversion", subtitle: "20/2σ, возврат к средней", regime: "RANGE", tier: "ADVANCED" },
  { id: "RSI2_PULLBACK", title: "RSI(2) Pullback", subtitle: "Короткий откат в тренде", regime: "PULLBACK", tier: "ADVANCED" },
  { id: "VOLATILITY_SQUEEZE", title: "Volatility Squeeze", subtitle: "Сжатие полос + объём", regime: "BREAKOUT", tier: "RESEARCH" },
  { id: "AUTO_REGIME", title: "VETO Regime Router", subtitle: "Правило по режиму рынка", regime: "ADAPTIVE", tier: "RESEARCH" },
] as const;
export type StrategyId=(typeof STRATEGIES)[number]["id"];
export type MarketRegime="TREND_UP"|"TREND_DOWN"|"RANGE"|"HIGH_VOL"|"LOW_VOL";
export type StrategySignal={
  coin:Coin;side:Side;confirmedAt:number;atr:number;
  strategy:StrategyId;model:StrategyId;regime:MarketRegime;reason:string;
};
export type MarketDiagnostics={
  regime:MarketRegime;atrPct:number;adx:number|null;rsi14:number|null;
  ema21:number|null;volatility:number;
  quality:"OK"|"INSUFFICIENT"|"GAPPED"|"EXTREME";
};
const avg=(a:readonly number[])=>a.reduce((s,v)=>s+v,0)/Math.max(1,a.length);
const std=(a:readonly number[])=>{
  const m=avg(a);return Math.sqrt(avg(a.map(v=>(v-m)*(v-m))));
};
export function ema(values:readonly number[],length:number):number|null{
  if(length<2||values.length<length||values.some(v=>!Number.isFinite(v)||v<=0))return null;
  const multiplier=2/(length+1);
  let value=avg(values.slice(0,length));
  for(let i=length;i<values.length;i++)value+=(values[i]!-value)*multiplier;
  return value;
}
export function rsi(values:readonly number[],period=14):number|null{
  if(period<2||values.length<period+1)return null;
  const v=values.slice(-period-1);
  let up=0,down=0;
  for(let i=1;i<v.length;i++){
    const delta=v[i]!-v[i-1]!;
    up+=Math.max(0,delta);down+=Math.max(0,-delta);
  }
  if(!up&&!down)return 50;
  if(!down)return 100;
  return 100-100/(1+up/down);
}
export function adx(bars:readonly Bar[],period=14):{
  value:number;plusDI:number;minusDI:number;
}|null{
  if(bars.length<period*2+2)return null;
  const ranges:number[]=[],plus:number[]=[],minus:number[]=[];
  for(let i=1;i<bars.length;i++){
    const prev=bars[i-1]!,bar=bars[i]!;
    const rise=bar.h-prev.h,fall=prev.l-bar.l;
    plus.push(rise>fall&&rise>0?rise:0);
    minus.push(fall>rise&&fall>0?fall:0);
    ranges.push(Math.max(bar.h-bar.l,Math.abs(bar.h-prev.c),Math.abs(bar.l-prev.c)));
  }
  let tr=ranges.slice(0,period).reduce((s,v)=>s+v,0);
  let up=plus.slice(0,period).reduce((s,v)=>s+v,0);
  let down=minus.slice(0,period).reduce((s,v)=>s+v,0);
  const dx:number[]=[];let plusDI=0,minusDI=0;
  for(let i=period-1;i<ranges.length;i++){
    if(i>=period){
      tr=tr-tr/period+ranges[i]!;
      up=up-up/period+plus[i]!;
      down=down-down/period+minus[i]!;
    }
    plusDI=100*up/Math.max(tr,1e-12);
    minusDI=100*down/Math.max(tr,1e-12);
    const total=plusDI+minusDI;
    dx.push(total?100*Math.abs(plusDI-minusDI)/total:0);
  }
  if(dx.length<period)return null;
  let value=avg(dx.slice(0,period));
  for(let i=period;i<dx.length;i++)value=(value*(period-1)+dx[i]!)/period;
  return {value,plusDI,minusDI};
}
export function diagnostics(bars:readonly Bar[]):MarketDiagnostics{
  const blank:MarketDiagnostics={regime:"RANGE",atrPct:0,adx:null,
    rsi14:null,ema21:null,volatility:0,quality:"INSUFFICIENT"};
  if(bars.length<85)return blank;
  if(bars.some((b,i)=>!Number.isFinite(b.c)||b.c<=0||
    b.h<Math.max(b.o,b.c)||b.l>Math.min(b.o,b.c)||
    (i>0&&b.t-bars[i-1]!.t!==3600000)))return {...blank,quality:"GAPPED"};
  const closes=bars.map(b=>b.c);
  const tr=bars.slice(-15).map((b,i,a)=>i===0?b.h-b.l:
    Math.max(b.h-b.l,Math.abs(b.h-a[i-1]!.c),Math.abs(b.l-a[i-1]!.c)));
  const atrPct=avg(tr.slice(1))/bars.at(-1)!.c*100;
  const trend=adx(bars);
  const fast=ema(closes,21),slow=ema(closes,55);
  const volatility=std(closes.slice(-20))/bars.at(-1)!.c*100;
  const quality=atrPct<.06||atrPct>8?"EXTREME":"OK";
  const regime:MarketRegime=atrPct>5||volatility>5?"HIGH_VOL":
    trend&&trend.value>=23&&fast!==null&&slow!==null&&fast>slow?"TREND_UP":
    trend&&trend.value>=23&&fast!==null&&slow!==null&&fast<slow?"TREND_DOWN":
    volatility<.35?"LOW_VOL":"RANGE";
  return {regime,atrPct,adx:trend?.value??null,rsi14:rsi(closes),
    ema21:fast,volatility,quality};
}
function choose(bars:readonly Bar[],model:StrategyId,d:MarketDiagnostics):
{side:Side;reason:string}|null{
  const last=bars.at(-1)!,prev=bars.at(-2)!;
  const c=bars.map(b=>b.c);
  const e9=ema(c,9),e21=ema(c,21),e55=ema(c,55);
  const p9=ema(c.slice(0,-1),9),p21=ema(c.slice(0,-1),21);
  const trendUp=d.regime==="TREND_UP",trendDown=d.regime==="TREND_DOWN";
  const strength=adx(bars);
  if(model==="EMA_TREND"){
    if(e9===null||e21===null||p9===null||p21===null)return null;
    if(e9>e21&&p9>p21&&prev.c>p9&&last.c>e9&&trendUp&&last.c>prev.c)
      return {side:"LONG",reason:"EMA 9>21, two closes, ADX uptrend"};
    if(e9<e21&&p9<p21&&prev.c<p9&&last.c<e9&&trendDown&&last.c<prev.c)
      return {side:"SHORT",reason:"EMA 9<21, two closes, ADX downtrend"};
  }
  if(model==="DONCHIAN_20"){
    const window=bars.slice(-22,-2);
    const high=Math.max(...window.map(b=>b.h)),low=Math.min(...window.map(b=>b.l));
    if(prev.c>high&&last.c>high&&trendUp)return {side:"LONG",reason:"Donchian20, 2 confirmed closes above"};
    if(prev.c<low&&last.c<low&&trendDown)return {side:"SHORT",reason:"Donchian20, 2 confirmed closes below"};
  }
  if(model==="MACD_MOMENTUM"){
    // Canonical incremental MACD(12,26,9) from all already-observed closes.
    // Compute full EMA streams, not a truncated 11-point signal seed.
    const stream=(v:readonly number[],length:number)=>{
      if(v.length<length)return [] as number[];
      const out=[avg(v.slice(0,length))];
      const k=2/(length+1);
      for(let i=length;i<v.length;i++)out.push(out.at(-1)!+(v[i]!-out.at(-1)!)*k);
      return out;
    };
    const fast=stream(c,12),slow=stream(c,26);
    const macd=slow.map((v,i)=>fast[i+14]!-v);
    const macdSignal=stream(macd,9);
    const mNow=macd.at(-1)!,mPrev=macd.at(-2)!;
    const sigNow=macdSignal.at(-1),sigPrev=macdSignal.at(-2);
    if(sigNow===undefined||sigPrev===undefined||!strength||strength.value<20)return null;
    if(mNow>sigNow&&mPrev<=sigPrev&&trendUp)
      return {side:"LONG",reason:"MACD 12/26/9 bullish cross, ADX>=20"};
    if(mNow<sigNow&&mPrev>=sigPrev&&trendDown)
      return {side:"SHORT",reason:"MACD 12/26/9 bearish cross, ADX>=20"};
  }
  if(model==="ADX_TREND"){
    if(!strength||strength.value<25||e21===null||e55===null)return null;
    if(strength.plusDI>strength.minusDI*1.1&&e21>e55&&last.c>prev.h&&trendUp)
      return {side:"LONG",reason:"ADX>25, DI+ dominant, EMA 21>55"};
    if(strength.minusDI>strength.plusDI*1.1&&e21<e55&&last.c<prev.l&&trendDown)
      return {side:"SHORT",reason:"ADX>25, DI- dominant, EMA 21<55"};
  }
  if(model==="BOLLINGER_REVERSION"){
    if(strength&&strength.value>=25)return null;
    const old=c.slice(-21,-1),now=c.slice(-20);
    const m0=avg(old),s0=std(old),m1=avg(now),s1=std(now);
    if(prev.c<m0-2*s0&&last.c>m1-2*s1&&last.c<m1&&(rsi(c)??100)<48)
      return {side:"LONG",reason:"Bollinger(20,2) lower-band re-entry"};
    if(prev.c>m0+2*s0&&last.c<m1+2*s1&&last.c>m1&&(rsi(c)??0)>52)
      return {side:"SHORT",reason:"Bollinger(20,2) upper-band re-entry"};
  }
  if(model==="RSI2_PULLBACK"){
    const past=rsi(c.slice(0,-1),2),now=rsi(c,2);
    if(past===null||now===null||e21===null||e55===null)return null;
    if(e21>e55&&past<12&&now>=12&&last.c>e55)
      return {side:"LONG",reason:"RSI(2) oversold recovery in EMA uptrend"};
    if(e21<e55&&past>88&&now<=88&&last.c<e55)
      return {side:"SHORT",reason:"RSI(2) overbought recovery in EMA downtrend"};
  }
  if(model==="VOLATILITY_SQUEEZE"){
    const widths=Array.from({length:32},(_,i)=>{
      const series=c.slice(0,c.length-31+i).slice(-20);
      return 4*std(series)/Math.max(avg(series),1e-9);
    });
    const current=widths.at(-1)!,rank=widths.slice(0,-1).filter(v=>v<current).length/31;
    const vol=avg(bars.slice(-21,-1).map(b=>b.v));
    if(rank>.35||vol<=0||last.v<1.2*vol)return null;
    const hi=Math.max(...bars.slice(-11,-1).map(b=>b.h));
    const lo=Math.min(...bars.slice(-11,-1).map(b=>b.l));
    if(last.c>hi&&last.c>prev.c)return {side:"LONG",reason:"BB width bottom 35%, volume breakout"};
    if(last.c<lo&&last.c<prev.c)return {side:"SHORT",reason:"BB width bottom 35%, volume breakdown"};
  }
  if(model==="SWING_BREAKOUT"){
    const hi:number[]=[],lo:number[]=[];
    for(let i=2;i<bars.length-3;i++){
      const b=bars[i]!,segment=bars.slice(i-2,i+3);
      if(segment.every((v,j)=>j===2||b.h>v.h))hi.push(b.h);
      if(segment.every((v,j)=>j===2||b.l<v.l))lo.push(b.l);
    }
    const high=hi.at(-1),low=lo.at(-1);
    if(high===undefined||low===undefined||e9===null||e21===null)return null;
    if(last.c>high&&prev.c>high&&e9>e21)
      return {side:"LONG",reason:"Confirmed swing break, EMA9>EMA21"};
    if(last.c<low&&prev.c<low&&e9<e21)
      return {side:"SHORT",reason:"Confirmed swing breakdown, EMA9<EMA21"};
  }
  return null;
}
export function strategySignal(bars:readonly Bar[],selected:StrategyId="SWING_BREAKOUT"):
StrategySignal|null{
  const history=bars.slice(-120);
  const last=history.at(-1);
  if(!last)return null;
  const d=diagnostics(history);
  // No new position in extreme realized volatility, regardless of mode.
  if(d.quality!=="OK"||d.regime==="HIGH_VOL")return null;
  const model:StrategyId=selected!=="AUTO_REGIME"?selected:
    d.regime==="TREND_UP"||d.regime==="TREND_DOWN"?"EMA_TREND":
    d.regime==="LOW_VOL"?"VOLATILITY_SQUEEZE":"BOLLINGER_REVERSION";
  const result=choose(history,model,d);
  if(!result)return null;
  const tr=history.slice(-15).map((b,i,a)=>i===0?b.h-b.l:
    Math.max(b.h-b.l,Math.abs(b.h-a[i-1]!.c),Math.abs(b.l-a[i-1]!.c)));
  const value=avg(tr.slice(1));
  if(value<=0||!Number.isFinite(value))return null;
  const reason=model+" · "+result.reason+" · "+d.regime+
    " · ATR "+d.atrPct.toFixed(2)+"% · ADX "+(d.adx?.toFixed(1)??"—");
  return {coin:last.coin,side:result.side,confirmedAt:last.T,atr:value,
    strategy:selected,model,regime:d.regime,reason};
}
