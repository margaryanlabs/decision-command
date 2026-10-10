/**
 * Paper Lab v0.1 — deterministic, browser-only HISTORICAL REPLAY.
 * No brokerage connection, live-forward execution, authentication or scientific authority.
 * An intent formed at close[t] is filled at close[t+1], not with knowledge of future prices.
 */
export type ReplayBar = { time: number; close: number };
export type ReplaySide = "BUY" | "SELL";
export type ReplayStrategy = "sma" | "breakout" | "mean-reversion" | "buy-hold" | "cash";
export type ReplayIntent = { side: ReplaySide; fraction: number; provenance: "MANUAL" | "RULE" };
export type ReplayFill = {
  id: string; time: number; side: ReplaySide; provenance: ReplayIntent["provenance"];
  quantity: number; price: number; feeUsd: number; notionalUsd: number; realizedUsd: number;
};
export type ReplaySession = {
  bars: ReplayBar[]; source: string; startUsd: number; startIndex: number;
  pointer: number; cashUsd: number; quantity: number; basisUsd: number;
  realizedUsd: number; feesUsd: number; pending: ReplayIntent | null;
  fills: ReplayFill[]; curve: {time:number; equityUsd:number}[];
  strategy: ReplayStrategy; feeBps: number; slippageBps: number;
};

function finite(n: number) { return Number.isFinite(n); }
export function createPaperReplay(
  rows: readonly ReplayBar[], startUsd: number, source: string,
  options: { feeBps?: number; slippageBps?: number; strategy?: ReplayStrategy } = {},
): ReplaySession {
  if (!Array.isArray(rows) || rows.length < 64 || rows.length > 5000)
    throw new Error("Provide 64–5000 chronological closed bars");
  if (!finite(startUsd) || startUsd < 100 || startUsd > 1_000_000)
    throw new Error("Virtual starting capital must be $100–$1,000,000");
  const feeBps=options.feeBps ?? 10,slippageBps=options.slippageBps ?? 5;
  if (![feeBps,slippageBps].every(n=>finite(n)&&n>=0&&n<=200))
    throw new Error("Invalid simulated execution costs");
  let last=-Infinity;
  for(const [i,bar] of rows.entries()){
    if (!finite(bar.time)||!finite(bar.close)||bar.close<=0||bar.time<=last)
      throw new Error("Invalid bar at "+i);
    last=bar.time;
  }
  const bars=rows.map(x=>({time:x.time,close:x.close}));
  const startIndex=39;
  return {
    bars,source,startUsd,startIndex,pointer:startIndex,cashUsd:startUsd,quantity:0,
    basisUsd:0,realizedUsd:0,feesUsd:0,pending:null,fills:[],
    curve:[{time:bars[startIndex]!.time,equityUsd:startUsd}],
    strategy:options.strategy??"sma",feeBps,slippageBps,
  };
}

export function paperEquity(s:ReplaySession):number{
  return s.cashUsd+s.quantity*s.bars[s.pointer]!.close;
}
export function replaySignal(s:ReplaySession):ReplayIntent|null {
  const i=s.pointer,p=s.bars.slice(0,i+1).map(x=>x.close),current=p[i]!;
  if(s.strategy==="cash")return null;
  if(s.strategy==="buy-hold")return (i===s.startIndex && s.quantity<=1e-12)?{side:"BUY",fraction:1,provenance:"RULE"}:null;
  if(s.strategy==="mean-reversion"){
    const mean=p.slice(i-20,i+1).reduce((a,b)=>a+b,0)/21;
    if(s.quantity<=1e-12 && current<mean*.98)return {side:"BUY",fraction:1,provenance:"RULE"};
    if(s.quantity>1e-12 && current>mean*1.005)return {side:"SELL",fraction:1,provenance:"RULE"};
    return null;
  }
  if(s.strategy==="sma"){
    const short=p.slice(i-7,i+1).reduce((a,b)=>a+b,0)/8;
    const long=p.slice(i-20,i+1).reduce((a,b)=>a+b,0)/21;
    if (s.quantity<=1e-12 && short>long*1.001) return {side:"BUY",fraction:1,provenance:"RULE"};
    if (s.quantity>1e-12 && short<long*.999) return {side:"SELL",fraction:1,provenance:"RULE"};
  } else if(s.strategy==="breakout") {
    const high=Math.max(...p.slice(i-20,i)),low=Math.min(...p.slice(i-10,i));
    if(s.quantity<=1e-12 && current>high*1.002) return {side:"BUY",fraction:1,provenance:"RULE"};
    if(s.quantity>1e-12 && current<low*.998) return {side:"SELL",fraction:1,provenance:"RULE"};
  }
  return null;
}
export function queueReplayIntent(s:ReplaySession,side:ReplaySide,fraction=1):ReplaySession {
  if(s.pointer>=s.bars.length-1)throw new Error("Replay finished");
  if (s.pending)throw new Error("One pending simulated order already exists");
  if (!finite(fraction)||fraction<=0||fraction>1)throw new Error("Invalid order fraction");
  if (side==="BUY" && s.cashUsd<.01)throw new Error("Insufficient virtual cash");
  if (side==="SELL" && s.quantity<=1e-12)throw new Error("No virtual position to sell");
  return {...s,pending:{side,fraction,provenance:"MANUAL"}};
}
/** Move time forward. Only the next bar is revealed AFTER an order intent is fixed. */
export function advanceReplay(s:ReplaySession,autonomous=false):ReplaySession {
  if(s.pointer>=s.bars.length-1)return s;
  const intent=s.pending ?? (autonomous?replaySignal(s):null);
  const pointer=s.pointer+1, bar=s.bars[pointer]!;
  let cashUsd=s.cashUsd,quantity=s.quantity,basisUsd=s.basisUsd;
  let realizedUsd=s.realizedUsd,feesUsd=s.feesUsd;
  let fills=s.fills;
  if(intent){
    const rate=s.feeBps/10000,slip=s.slippageBps/10000;
    const px=bar.close*(intent.side==="BUY"?1+slip:1-slip);
    if(intent.side==="BUY" && cashUsd>.01){
      const spend=cashUsd*intent.fraction,fee=spend*rate,units=(spend-fee)/px;
      if(units>0){
        cashUsd-=spend;quantity+=units;basisUsd+=spend;feesUsd+=fee;
        fills=[...fills,{id:"F"+pointer+"-"+fills.length,time:bar.time,side:"BUY",provenance:intent.provenance,quantity:units,price:px,feeUsd:fee,notionalUsd:spend-fee,realizedUsd:0}];
      }
    }else if(intent.side==="SELL" && quantity>1e-12){
      const units=quantity*intent.fraction,notional=units*px,fee=notional*rate,net=notional-fee;
      const releasedBasis=basisUsd*intent.fraction,realized=net-releasedBasis;
      cashUsd+=net;quantity-=units;basisUsd-=releasedBasis;realizedUsd+=realized;feesUsd+=fee;
      if(quantity<1e-12){quantity=0;basisUsd=0;}
      fills=[...fills,{id:"F"+pointer+"-"+fills.length,time:bar.time,side:"SELL",provenance:intent.provenance,quantity:units,price:px,feeUsd:fee,notionalUsd:notional,realizedUsd:realized}];
    }
  }
  const equityUsd=cashUsd+quantity*bar.close;
  return {...s,pointer,cashUsd,quantity,basisUsd,realizedUsd,feesUsd,pending:null,
    fills,curve:[...s.curve,{time:bar.time,equityUsd}]};
}
export function advanceMany(s:ReplaySession,count:number,autonomous=true):ReplaySession {
  if(!Number.isInteger(count)||count<1||count>250)throw new Error("Invalid replay batch");
  let next=s;
  for(let i=0;i<count && next.pointer<next.bars.length-1;i++)next=advanceReplay(next,autonomous);
  return next;
}
export function replayMetrics(s:ReplaySession) {
  const equityUsd=paperEquity(s),netPct=(equityUsd/s.startUsd-1)*100;
  let peak=s.startUsd,drawdownPct=0;
  for(const v of s.curve){peak=Math.max(peak,v.equityUsd);drawdownPct=Math.max(drawdownPct,(1-v.equityUsd/peak)*100);}
  const rawHoldPct=(s.bars[s.pointer]!.close/s.bars[s.startIndex]!.close-1)*100;
  return {equityUsd,netPct,drawdownPct,rawHoldPct,unrealizedUsd:s.quantity*s.bars[s.pointer]!.close-s.basisUsd,tradeCount:s.fills.length};
}
export function syntheticReplayBars():ReplayBar[]{
  const bars:ReplayBar[]=[];
  let p=65000;
  const first=Date.UTC(2026,0,1);
  for(let i=0;i<280;i++){
    const r=.0007+.012*Math.sin(i*.27)+.004*Math.sin(i*.91)
      +(i>128&&i<174?-.009:0)+(i>213?.006:0);
    p=Math.max(500,p*(1+r));
    bars.push({time:first+i*3600000,close:Math.round(p*100)/100});
  }
  return bars;
}

/** Descriptive chart points built strictly from the already-revealed replay window. */
export function replayPerformanceSeries(s:ReplaySession){
  if(s.curve.length!==s.pointer-s.startIndex+1)throw new Error("Replay performance history is misaligned");
  const initialClose=s.bars[s.startIndex]!.close;
  let peak=s.startUsd,benchmarkPeak=s.startUsd;
  return s.curve.map((row,i)=>{
    const bar=s.bars[s.startIndex+i]!;
    if(bar.time!==row.time||!Number.isFinite(row.equityUsd)||row.equityUsd<0)
      throw new Error("Replay history has inconsistent timestamps or capital");
    const benchmarkUsd=s.startUsd*bar.close/initialClose;
    peak=Math.max(peak,row.equityUsd);
    benchmarkPeak=Math.max(benchmarkPeak,benchmarkUsd);
    return {
      step:i,time:row.time,
      equityUsd:row.equityUsd,
      netReturnPct:100*(row.equityUsd/s.startUsd-1),
      grossBenchmarkPct:100*(bar.close/initialClose-1),
      drawdownPct:100*(row.equityUsd/peak-1),
      benchmarkDrawdownPct:100*(benchmarkUsd/benchmarkPeak-1),
    };
  });
}
