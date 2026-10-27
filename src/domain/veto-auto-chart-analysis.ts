/**
 * VETO AUTO CHART / verified observations + deterministic educational analysis.
 * Does not predict prices, grant trade admission or execute exchange orders.
 */
export const AUTO_CHART_SYMBOLS = ["BTC","ETH","SOL","BNB","XRP","DOGE","AVAX","LINK","SUI","AAVE"] as const;
export const AUTO_CHART_INTERVALS = ["1m","5m","15m","1h","4h","1d"] as const;
export type ChartInterval = (typeof AUTO_CHART_INTERVALS)[number];
export const AUTO_CHART_MS: Record<ChartInterval,number> = {
  "1m":60_000,"5m":300_000,"15m":900_000,"1h":3_600_000,"4h":14_400_000,"1d":86_400_000,
};
export type VerifiedChartBar = {at:number;closedAt:number;open:number;high:number;low:number;close:number;volume:number};
export type ChartBand = {kind:"support"|"resistance";price:number;lower:number;upper:number;touches:number;
  proof:Array<{at:number;price:number}>};
export type ChartLine = {startIndex:number;endIndex:number;startPrice:number;endPrice:number;kind:"support"|"resistance";
  startAt:number;endAt:number};
export type TechnicalReadout = {
  latest:number; at:number; count:number; trend:"UP"|"DOWN"|"SIDEWAYS";
  ema20:(number|null)[]; ema50:(number|null)[];
  rsi14:number|null; atr14:number|null;
  bands:ChartBand[]; lines:ChartLine[];
  fibonacci:{low:number;high:number;lowAt:number;highAt:number;direction:"UP"|"DOWN";levels:Array<{ratio:number;price:number}>}|null;
  evidence:string[]; warnings:string[];
};
const finite=(x:number)=>Number.isFinite(x)&&x>0;
const round=(x:number)=>Number(x.toPrecision(12));
const clamp=(x:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,x));
/** Reject invalid/gapped/out-of-order history. Never invent interim candles. */
export function verifyAutoChartBars(raw:readonly VerifiedChartBar[],interval:ChartInterval,now:number):VerifiedChartBar[] {
  if(!Number.isFinite(now)||!Array.isArray(raw)||raw.length>250||!AUTO_CHART_MS[interval])return [];
  const duration=AUTO_CHART_MS[interval];
  const valid=raw.filter(b=>b && Number.isFinite(b.at)&&Number.isFinite(b.closedAt)&&
    b.at%duration===0 && Math.abs(b.closedAt-(b.at+duration-1))<=1 &&
    b.closedAt<=now && b.closedAt>now-duration*215 &&
    [b.open,b.high,b.low,b.close].every(finite) && Number.isFinite(b.volume)&&b.volume>=0 &&
    b.low<=Math.min(b.open,b.close) && b.high>=Math.max(b.open,b.close));
  // Invalid source records cannot silently downgrade to an earlier "live"
  // candle. Server must drop any *still-open* tail before calling this.
  if(valid.length!==raw.length)return [];
  valid.sort((a,b)=>a.at-b.at);
  const tail:VerifiedChartBar[]=[];
  for(const bar of valid){
    if(tail.length && bar.at===tail.at(-1)!.at)return [];
    if(tail.length && bar.at-tail.at(-1)!.at!==duration)tail.length=0;
    tail.push(bar);
  }
  const last=tail.at(-1);
  if(!last || now-last.closedAt>duration*2+120_000 || tail.length<55)return [];
  return tail.slice(-120);
}
function calcEma(values:number[],n:number):(number|null)[]{
  const out:Array<number|null>=Array(values.length).fill(null);
  if(values.length<n)return out;
  let ema=values.slice(0,n).reduce((a,b)=>a+b,0)/n;
  out[n-1]=round(ema);
  for(let i=n;i<values.length;i++){ema+=(values[i]!-ema)*2/(n+1);out[i]=round(ema);}
  return out;
}
function calcRsi(values:number[],n=14):number|null {
  if(values.length<n+1)return null;
  let gain=0,loss=0;
  for(let i=1;i<=n;i++){const d=values[i]!-values[i-1]!;gain+=Math.max(0,d);loss+=Math.max(0,-d);}
  gain/=n;loss/=n;
  for(let i=n+1;i<values.length;i++){
    const d=values[i]!-values[i-1]!;
    gain=(gain*(n-1)+Math.max(0,d))/n;
    loss=(loss*(n-1)+Math.max(0,-d))/n;
  }
  if(loss===0)return gain===0?50:100;
  return round(100-100/(1+gain/loss));
}
function calcAtr(b:readonly VerifiedChartBar[],n=14):number|null {
  if(b.length<n+1)return null;
  const tr:number[]=[];
  for(let i=1;i<b.length;i++)tr.push(Math.max(b[i]!.high-b[i]!.low,Math.abs(b[i]!.high-b[i-1]!.close),Math.abs(b[i]!.low-b[i-1]!.close)));
  let atr=tr.slice(0,n).reduce((a,b)=>a+b,0)/n;
  for(let i=n;i<tr.length;i++)atr=(atr*(n-1)+tr[i]!)/n;
  return round(atr);
}
type ObservedPivot = {index:number;price:number;at:number};
function pivots(b:readonly VerifiedChartBar[],kind:"high"|"low"):ObservedPivot[]{
  const out:ObservedPivot[]=[];
  // Two completed candles after a pivot are required for confirmation.
  for(let i=2;i<b.length-2;i++){
    const p=kind==="high"?b[i]!.high:b[i]!.low;
    const others=[i-2,i-1,i+1,i+2].map(k=>kind==="high"?b[k]!.high:b[k]!.low);
    if(kind==="high"?others.every(x=>p>x):others.every(x=>p<x))out.push({index:i,price:p,at:b[i]!.at});
  }
  return out;
}
function nearbyBands(points:ObservedPivot[],kind:ChartBand["kind"],atr:number,last:number):ChartBand[]{
  const radius=Math.max(atr*.38,last*.0015);
  const sorted=[...points].sort((a,b)=>a.price-b.price);
  const clusters:Array<{price:number;pivots:ObservedPivot[]}>= [];
  for(const p of sorted){
    let group=clusters.find(c=>Math.abs(c.price-p.price)<=radius);
    if(!group){group={price:p.price,pivots:[]};clusters.push(group);}
    group.pivots.push(p);
    group.price=group.pivots.reduce((total,x)=>total+x.price,0)/group.pivots.length;
  }
  return clusters.filter(c=>c.pivots.length>=2 && (kind==="support"?c.price<=last:c.price>=last))
    .sort((a,b)=>Math.abs(a.price-last)-Math.abs(b.price-last))
    .slice(0,2).map(c=>({
      kind,price:round(c.price),lower:round(c.price-radius),upper:round(c.price+radius),
      touches:c.pivots.length,
      // Timestamped confirmed pivots are enough to reconstruct WHY this zone
      // exists; do not expose a proof for an as-yet-unconfirmed swing.
      proof:c.pivots.map(p=>({at:p.at,price:round(p.price)})).sort((a,b)=>a.at-b.at),
    }));
}
function lineOf(points:ObservedPivot[],kind:ChartLine["kind"]):ChartLine|null{
  if(points.length<2)return null;
  const end=points.at(-1)!,start=points.at(-2)!;
  if(end.index<=start.index)return null;
  return {kind,startIndex:start.index,endIndex:end.index,startPrice:round(start.price),endPrice:round(end.price),
    startAt:start.at,endAt:end.at};
}
/** Real observed bar calculations, no LLM, no retrospective "AI signal" claims. */
export function analyzeAutoChart(b:readonly VerifiedChartBar[]):TechnicalReadout|null {
  if(b.length<55)return null;
  const closes=b.map(c=>c.close),latest=closes.at(-1)!;
  const ema20=calcEma(closes,20),ema50=calcEma(closes,50);
  const a=ema20.at(-1),z=ema50.at(-1);
  if(a==null||z==null)return null;
  const delta=(a-z)/latest;
  const trend=delta>.0015 && latest>a?"UP":delta<-.0015 && latest<a?"DOWN":"SIDEWAYS";
  const atr14=calcAtr(b),rsi14=calcRsi(closes);
  const highs=pivots(b,"high"),lows=pivots(b,"low");
  const bands=atr14?[
    ...nearbyBands(lows,"support",atr14,latest),
    ...nearbyBands(highs,"resistance",atr14,latest),
  ]:[];
  const lines:ChartLine[]=[];
  const supportLine=lineOf(lows,"support"),resistanceLine=lineOf(highs,"resistance");
  if(supportLine)lines.push(supportLine);
  if(resistanceLine)lines.push(resistanceLine);
  const range=b.slice(-55);
  const low=Math.min(...range.map(c=>c.low)),high=Math.max(...range.map(c=>c.high));
  const lowIndex=range.findIndex(c=>c.low===low),highIndex=range.findIndex(c=>c.high===high);
  const direction:"UP"|"DOWN"=highIndex>lowIndex?"UP":"DOWN";
  const fib=high>low && (high-low)/latest>=.002
    ?{low:round(low),high:round(high),lowAt:range[lowIndex]!.at,highAt:range[highIndex]!.at,direction,
      levels:[.236,.382,.5,.618,.786].map(ratio=>({ratio,price:round(direction==="UP"?high-(high-low)*ratio:low+(high-low)*ratio)}))}
    :null;
  const evidence=[
    "EMA_20_50_FROM_CLOSED_BARS",
    "RSI_14_WILDER_FROM_CLOSED_BARS",
    "PIVOTS_REQUIRE_2_CONFIRMATION_BARS",
    "ZONES_REQUIRE_2_PIVOT_TOUCHES",
    "FIB_ANCHORED_TO_OBSERVED_55_BAR_EXTREMES",
  ];
  const warnings=["DETERMINISTIC_TECHNICAL_READOUT_NOT_AI_FORECAST","NO_PROFIT_PROBABILITY_OR_TRADE_ADMISSION","INDICATORS_CAN_CONFLICT"];
  return {latest:round(latest),at:b.at(-1)!.closedAt,count:b.length,trend,
    ema20,ema50,rsi14,atr14,bands,lines,fibonacci:fib,evidence,warnings};
}
