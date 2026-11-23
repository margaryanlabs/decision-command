/** Hyperliquid EYE historical market-pattern analogues.
 * Only source-verified completed 1h bars are used. Candidate similarity is
 * computed exclusively from data available at each historical anchor.
 * Outcomes are inspected AFTER ranking; no future-return lookahead.
 * These are NOT historical macro-event analogues or trading forecasts.
 */
export type EyeHistoricalHorizon=4|24;
export type EyeHistoricalFeature={
  change4hPct:number;change24hPct:number;realizedVol24hPct:number;
};
export type EyeHistoricalMatch={
  anchorCloseAt:number;distance:number;features:EyeHistoricalFeature;
  outcome4hPct:number;outcome24hPct:number;
  /** 25 bars: anchor and subsequent 24 hourly closing observations. */
  observedPath24hPct:number[];
};
export type EyeHistoricalAnalogReport={
  source:"Hyperliquid";instrumentType:"PERPETUAL";
  symbol:string;status:"OBSERVED"|"INSUFFICIENT_HISTORY"|"UNAVAILABLE";
  observedAt:number;anchorCloseAt:number|null;
  historyStartAt:number|null;historyEndAt:number|null;
  sourceBars:number;eligibleCandidates:number;sampleSpanDays:number;
  current:EyeHistoricalFeature|null;
  matches:EyeHistoricalMatch[];
  outcomes:{
    count:number;median4hPct:number|null;median24hPct:number|null;
    min24hPct:number|null;max24hPct:number|null;
    positive24hCount:number;
  };
  methodology:"closed 1h lookback matching on 4h/24h returns and 24h realized volatility; future outcomes excluded from ranking";
};
const HOUR=3600000;
const METHOD="closed 1h lookback matching on 4h/24h returns and 24h realized volatility; future outcomes excluded from ranking" as const;
const SYMBOL=/^[A-Z0-9_-]{1,22}$/;
const MAX_BARS=1100;
const MAX_AGE=43*24*HOUR;
type Candle={t:number;T:number;o:number;h:number;l:number;c:number};
const obj=(raw:unknown):Record<string,unknown>=>
  raw!==null&&typeof raw==="object"&&!Array.isArray(raw)?raw as Record<string,unknown>:{};
const number=(v:unknown):number=>typeof v==="string"||typeof v==="number"?Number(v):NaN;
const blank=(symbol:string):EyeHistoricalAnalogReport=>({
  source:"Hyperliquid",instrumentType:"PERPETUAL",symbol,status:"UNAVAILABLE",
  observedAt:0,anchorCloseAt:null,historyStartAt:null,historyEndAt:null,
  sourceBars:0,eligibleCandidates:0,sampleSpanDays:0,current:null,matches:[],
  outcomes:{count:0,median4hPct:null,median24hPct:null,
    min24hPct:null,max24hPct:null,positive24hCount:0},
  methodology:METHOD
});
function parseBar(raw:unknown,now:number):Candle|null{
  const x=obj(raw),t=number(x["t"]),T=number(x["T"]),
    o=number(x["o"]),h=number(x["h"]),l=number(x["l"]),c=number(x["c"]);
  if(!Number.isSafeInteger(t)||!Number.isSafeInteger(T)||t%HOUR!==0||
    T-t!==HOUR-1||t<now-MAX_AGE||t>now||
    ![o,h,l,c].every(v=>Number.isFinite(v)&&v>0)||
    h<Math.max(o,c,l)||l>Math.min(o,c,h))return null;
  return {t,T,o,h,l,c};
}
function percent(next:number,previous:number):number{
  return 100*(next/previous-1);
}
function features(bars:readonly Candle[],i:number):EyeHistoricalFeature|null{
  if(i<24)return null;
  let logSquares=0;
  for(let j=i-23;j<=i;j++){
    const ratio=bars[j]!.c/bars[j-1]!.c;
    const value=Math.log(ratio);
    if(!Number.isFinite(value))return null;
    logSquares+=value*value;
  }
  const change4hPct=percent(bars[i]!.c,bars[i-4]!.c);
  const change24hPct=percent(bars[i]!.c,bars[i-24]!.c);
  const realizedVol24hPct=100*Math.sqrt(logSquares);
  return [change4hPct,change24hPct,realizedVol24hPct].every(Number.isFinite)
    ?{change4hPct,change24hPct,realizedVol24hPct}:null;
}
/** Scale keeps volatility and return percentages dimensionally comparable.
 * The scale is predeclared and does not use candidate outcomes.
 */
function similarity(current:EyeHistoricalFeature,older:EyeHistoricalFeature){
  const d4=(current.change4hPct-older.change4hPct)/2.5;
  const d24=(current.change24hPct-older.change24hPct)/6;
  const dvol=(current.realizedVol24hPct-older.realizedVol24hPct)/5;
  return Math.sqrt(.32*d4*d4+.38*d24*d24+.30*dvol*dvol);
}
function median(values:readonly number[]):number|null{
  if(!values.length)return null;
  const ordered=[...values].sort((a,b)=>a-b),m=ordered.length/2;
  return ordered.length%2===0?(ordered[m-1]!+ordered[m]!)/2:ordered[Math.floor(m)]!;
}
export function buildEyeHistoricalAnalogs(
  raw:unknown,symbol:string,now:number,limit=5
):EyeHistoricalAnalogReport {
  const fail=()=>blank(symbol);
  if(!SYMBOL.test(symbol)||!Number.isSafeInteger(now)||
    !Array.isArray(raw)||raw.length<75||raw.length>MAX_BARS)return fail();
  const candles:Candle[]=[],seen=new Set<number>();
  for(const item of raw){
    const c=parseBar(item,now);
    if(!c||seen.has(c.t))return fail();
    seen.add(c.t);
    if(c.T<=now)candles.push(c); // Exclude the still-open hour.
    else if(c.T-now>HOUR)return fail();
  }
  if(candles.length<75)return fail();
  candles.sort((a,b)=>a.t-b.t);
  for(let i=1;i<candles.length;i++)
    if(candles[i]!.t-candles[i-1]!.t!==HOUR)return fail();
  const last=candles.at(-1)!;
  if(now-last.T>2*HOUR)return fail();
  const result=blank(symbol);
  result.observedAt=now;
  result.anchorCloseAt=last.T;
  result.historyStartAt=candles[0]!.T;
  result.historyEndAt=last.T;
  result.sourceBars=candles.length;
  result.sampleSpanDays=(last.t-candles[0]!.t)/HOUR/24;
  const current=features(candles,candles.length-1);
  if(!current)return fail();
  result.current=current;
  const candidates:{i:number;distance:number;features:EyeHistoricalFeature}[]=[];
  // The final 24h is withheld from the historical *outcome* sample.
  // Anchor features only use bars <= candidate anchor, never future returns.
  for(let i=24;i<=candles.length-25;i++){
    const historical=features(candles,i);
    if(!historical)continue;
    const distance=similarity(current,historical);
    if(Number.isFinite(distance))candidates.push({i,distance,features:historical});
  }
  result.eligibleCandidates=candidates.length;
  if(result.eligibleCandidates<48){
    result.status="INSUFFICIENT_HISTORY";
    return result;
  }
  candidates.sort((a,b)=>a.distance-b.distance||a.i-b.i);
  const selected:typeof candidates=[];
  const maxMatches=Math.min(5,Math.max(1,Math.floor(limit)));
  for(const candidate of candidates){
    if(selected.some(s=>Math.abs(s.i-candidate.i)<48))continue;
    selected.push(candidate);
    if(selected.length>=maxMatches)break;
  }
  if(selected.length<3){
    result.status="INSUFFICIENT_HISTORY";
    return result;
  }
  result.matches=selected.map(match=>{
    const close=candles[match.i]!.c;
    const outcome4hPct=percent(candles[match.i+4]!.c,close);
    const outcome24hPct=percent(candles[match.i+24]!.c,close);
    return {
      anchorCloseAt:candles[match.i]!.T,distance:match.distance,features:match.features,
      outcome4hPct,outcome24hPct,
      observedPath24hPct:Array.from({length:25},(_,step)=>
        percent(candles[match.i+step]!.c,close))
    };
  });
  const outcomes4=result.matches.map(x=>x.outcome4hPct);
  const outcomes24=result.matches.map(x=>x.outcome24hPct);
  result.outcomes={
    count:result.matches.length,median4hPct:median(outcomes4),
    median24hPct:median(outcomes24),
    min24hPct:Math.min(...outcomes24),max24hPct:Math.max(...outcomes24),
    positive24hCount:outcomes24.filter(x=>x>0).length
  };
  result.status="OBSERVED";
  return result;
}
/** Validate the full payload, not only its status, before displaying analogues. */
export function verifyEyeHistoricalAnalogs(
  raw:unknown,symbol:string,now:number
):EyeHistoricalAnalogReport|null{
  const x=obj(raw);
  if(x["source"]!=="Hyperliquid"||x["instrumentType"]!=="PERPETUAL"||
    x["symbol"]!==symbol||x["methodology"]!==METHOD||
    !["OBSERVED","INSUFFICIENT_HISTORY","UNAVAILABLE"].includes(String(x["status"])))
    return null;
  if(x["status"]==="UNAVAILABLE")return x["observedAt"]===0&&
    x["anchorCloseAt"]===null&&Array.isArray(x["matches"])&&x["matches"].length===0
      ?raw as EyeHistoricalAnalogReport:null;
  const received=x["observedAt"],anchor=x["anchorCloseAt"],start=x["historyStartAt"],
    end=x["historyEndAt"],bars=x["sourceBars"],eligible=x["eligibleCandidates"];
  if(typeof received!=="number"||!Number.isSafeInteger(received)||
    now-received>300000||received>now+60000||
    typeof anchor!=="number"||!Number.isSafeInteger(anchor)||
    anchor>now||now-anchor>2*HOUR||
    typeof start!=="number"||!Number.isSafeInteger(start)||
    typeof end!=="number"||!Number.isSafeInteger(end)||end!==anchor||start>=end||
    (start+1)%HOUR!==0||(end+1)%HOUR!==0||
    typeof bars!=="number"||!Number.isSafeInteger(bars)||bars<75||bars>MAX_BARS||
    end-start!==(bars-1)*HOUR||
    typeof x["sampleSpanDays"]!=="number"||
    !Number.isFinite(x["sampleSpanDays"])||
    Math.abs(x["sampleSpanDays"]-(end-start)/HOUR/24)>1e-9||
    typeof eligible!=="number"||!Number.isSafeInteger(eligible)||
    eligible<0||eligible>bars||!Array.isArray(x["matches"])||
    x["matches"].length>5)return null;
  const f=obj(x["current"]);
  if(!["change4hPct","change24hPct","realizedVol24hPct"].every(key=>
    typeof f[key]==="number"&&Number.isFinite(f[key])))return null;
  let matches=0;
  const anchorSet=new Set<number>();
  for(const item of x["matches"]){
    const m=obj(item),at=m["anchorCloseAt"],distance=m["distance"],
      ret4=m["outcome4hPct"],ret24=m["outcome24hPct"];
    if(typeof at!=="number"||!Number.isSafeInteger(at)||at<=start||
      (at+1)%HOUR!==0||at+24*HOUR>anchor||anchorSet.has(at)||
      typeof distance!=="number"||!Number.isFinite(distance)||distance<0||
      typeof ret4!=="number"||!Number.isFinite(ret4)||
      typeof ret24!=="number"||!Number.isFinite(ret24)||
      !Array.isArray(m["observedPath24hPct"])||m["observedPath24hPct"].length!==25||
      m["observedPath24hPct"].some(v=>typeof v!=="number"||!Number.isFinite(v))||
      Math.abs(Number(m["observedPath24hPct"][0]))>1e-8||
      Math.abs(Number(m["observedPath24hPct"][4])-ret4)>1e-8||
      Math.abs(Number(m["observedPath24hPct"][24])-ret24)>1e-8)return null;
    const mf=obj(m["features"]);
    if(!["change4hPct","change24hPct","realizedVol24hPct"].every(key=>
      typeof mf[key]==="number"&&Number.isFinite(mf[key])))return null;
    anchorSet.add(at);matches++;
  }
  const sorted=[...anchorSet].sort((a,b)=>a-b);
  if(sorted.some((t,i)=>i>0&&t-sorted[i-1]!<48*HOUR))return null;
  const totals=obj(x["outcomes"]);
  if(totals["count"]!==matches)return null;
  if(x["status"]==="OBSERVED"&&matches<3)return null;
  if(x["status"]==="INSUFFICIENT_HISTORY"&&matches!==0)return null;
  const returns=(x["matches"] as unknown[]).map(item=>number(obj(item)["outcome24hPct"]));
  const four=(x["matches"] as unknown[]).map(item=>number(obj(item)["outcome4hPct"]));
  if(matches===0){
    if(["median4hPct","median24hPct","min24hPct","max24hPct"]
      .some(key=>totals[key]!==null)||totals["positive24hCount"]!==0)return null;
  }else{
    if(totals["median4hPct"]!==median(four)||
      totals["median24hPct"]!==median(returns)||
      totals["min24hPct"]!==Math.min(...returns)||
      totals["max24hPct"]!==Math.max(...returns)||
      totals["positive24hCount"]!==returns.filter(v=>v>0).length)return null;
  }
  return raw as EyeHistoricalAnalogReport;
}
