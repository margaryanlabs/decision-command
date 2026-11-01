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
  bars:readonly {closedAt:number;close:number}[];
  analysis:{at:number};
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
  if(!Array.isArray(packet.bars)||packet.bars.length<55)return false;
  const last=packet.bars.at(-1);
  return Boolean(last&&Number.isFinite(last.closedAt)&&
    Number.isFinite(last.close)&&last.close>0&&
    last.closedAt===packet.observedAt&&
    packet.analysis&&packet.analysis.at===packet.observedAt);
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
