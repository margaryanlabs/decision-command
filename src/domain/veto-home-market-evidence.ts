import { AUTO_CHART_MS, verifyAutoChartBars, type ChartInterval, type VerifiedChartBar } from "./veto-auto-chart-analysis.ts";

/**
 * Display gate for VETO Command Desk public completed-candle observations.
 *
 * A successful HTTP response is authoritative even when its content is
 * rejected. Only transport failures may retain an unexpired, identical
 * symbol+interval observation. Never reuse old research after a wrong-source
 * packet, invalid candle, or market-symbol change.
 */
export type HomeMarketEvidence={
  source:"HYPERLIQUID_PUBLIC_CLOSED";
  symbol:string;
  interval:string;
  observedAt:number;
  computedAt:number;
  expiresAt:number;
  bars:readonly VerifiedChartBar[];
  analysis:{at:number;latest:number};
};
export type HomeMarketSelectionMode="RECEIVED"|"TRANSPORT_ERROR";

export function validHomeMarketEvidence<T extends HomeMarketEvidence>(
  packet:T|null,
  symbol:string,
  interval:string,
  now:number,
):packet is T{
  if(!packet||!Number.isFinite(now))return false;
  if(packet.source!=="HYPERLIQUID_PUBLIC_CLOSED"||
     packet.symbol!==symbol||packet.interval!==interval)return false;
  if(!Number.isFinite(packet.expiresAt)||packet.expiresAt<=now||
     !Number.isFinite(packet.computedAt)||packet.computedAt>now+1_000||
     !Number.isFinite(packet.observedAt)||packet.observedAt>now+1_000)return false;
  const duration=AUTO_CHART_MS[interval as ChartInterval];
  if(!duration||!Array.isArray(packet.bars)||packet.bars.length<55||
     packet.bars.length>120)return false;
  // Share the original Chart verifier: no fabricated gaps, malformed OHLCV,
  // duplicates, missing closes or still-open candles. Preserve the incoming
  // order because the Home UI reads the original final bar.
  const bars=verifyAutoChartBars(packet.bars,interval as ChartInterval,now);
  if(bars.length!==packet.bars.length||
     bars.some((bar,index)=>bar.at!==packet.bars[index]?.at))return false;
  const last=bars.at(-1);
  const latest=packet.analysis?.latest;
  return Boolean(last&&Number.isFinite(last.closedAt)&&
    Number.isFinite(last.close)&&last.close>0&&
    last.closedAt===packet.observedAt&&
    packet.analysis?.at===packet.observedAt&&
    Number.isFinite(latest)&&
    Math.abs(latest-last.close)<=Math.max(1e-8,last.close*1e-10));
}

export function selectHomeMarketEvidence<T extends HomeMarketEvidence>(
  previous:T|null,
  received:T|null,
  symbol:string,
  interval:string,
  now:number,
  mode:HomeMarketSelectionMode,
):T|null{
  const candidate=mode==="RECEIVED"?received:previous;
  return validHomeMarketEvidence(candidate,symbol,interval,now)?candidate:null;
}
