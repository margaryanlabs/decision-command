import type {EyePulse} from "./eye-market-pulse.ts";
import type {EyeAutopsySnapshot} from "./eye-market-autopsy.ts";

/** EYE Challenge Desk — a falsifiable research outline, not causal attribution.
 * Every claim is a direct projection of measured data or indexed source records.
 */
export type EyeChallengeStatus=
  "DIRECTIONALLY_ALIGNED"|"MIXED_PEER_DIRECTIONS"|
  "DIRECT_HEADLINE_MENTIONS"|"NO_DIRECT_MENTIONS"|
  "TIMEFRAME_DIVERGENCE"|"TIMEFRAME_ALIGNMENT"|"INSUFFICIENT_EVIDENCE";
export type EyeChallengeCard={
  id:"BROAD_PARTICIPATION"|"ASSET_CATALYST"|"HORIZON_CONTRADICTION";
  status:EyeChallengeStatus;
  counts:{same:number;opposite:number;compared:number;directMentions:number};
  observed:{change4hPct:number|null;change24hPct:number|null};
  provenance:"HYPERLIQUID_SNAPSHOT"|"SOURCE_HEADLINES"|"CLOSED_EXCHANGE_CANDLES";
  /** No scoring, confidence or model-generated prediction. */
  limitation:string;
};
const validMove=(v:number)=>Number.isFinite(v)&&Math.abs(v)>=.25;
export function buildEyeChallengeDesk(
  pulse:EyePulse,autopsy:EyeAutopsySnapshot|null
):EyeChallengeCard[]{
  const market=pulse.snapshot;
  let same=0,opposite=0;
  if(market&&validMove(market.change24hPct))for(const peer of pulse.peers){
    if(!validMove(peer.change24hPct))continue;
    if(Math.sign(peer.change24hPct)===Math.sign(market.change24hPct))same++;
    else opposite++;
  }
  const compared=same+opposite;
  const marketStatus:EyeChallengeStatus=!market||compared<2
    ?"INSUFFICIENT_EVIDENCE":opposite>0?"MIXED_PEER_DIRECTIONS":
    "DIRECTIONALLY_ALIGNED";
  const direct=pulse.newsAsOf!==null?pulse.directCount:0;
  const newsStatus:EyeChallengeStatus=pulse.newsAsOf===null
    ?"INSUFFICIENT_EVIDENCE":direct>0?"DIRECT_HEADLINE_MENTIONS":"NO_DIRECT_MENTIONS";
  const freshAutopsy=autopsy?.status==="OBSERVED"||autopsy?.status==="PARTIAL";
  const a=autopsy!==null&&freshAutopsy&&autopsy.windows["4h"].status==="OBSERVED"
    ?autopsy.windows["4h"].changePct:null;
  const b=autopsy!==null&&freshAutopsy&&autopsy.windows["24h"].status==="OBSERVED"
    ?autopsy.windows["24h"].changePct:null;
  const change4hPct=typeof a==="number"&&Number.isFinite(a)?a:null;
  const change24hPct=typeof b==="number"&&Number.isFinite(b)?b:null;
  const horizonStatus:EyeChallengeStatus=change4hPct===null||change24hPct===null
    ?"INSUFFICIENT_EVIDENCE":
    validMove(change4hPct)&&validMove(change24hPct)&&
    Math.sign(change4hPct)!==Math.sign(change24hPct)
      ?"TIMEFRAME_DIVERGENCE":"TIMEFRAME_ALIGNMENT";
  const counts={same,opposite,compared,directMentions:direct};
  const observed={change4hPct,change24hPct};
  return [
    {id:"BROAD_PARTICIPATION",status:marketStatus,counts,observed,
      provenance:"HYPERLIQUID_SNAPSHOT",
      limitation:"Same-venue price direction cannot establish common macro causality or cross-asset contagion."},
    {id:"ASSET_CATALYST",status:newsStatus,counts,observed,
      provenance:"SOURCE_HEADLINES",
      limitation:"Literal headline mention cannot establish event-to-price causality, information novelty or timing."},
    {id:"HORIZON_CONTRADICTION",status:horizonStatus,counts,observed,
      provenance:"CLOSED_EXCHANGE_CANDLES",
      limitation:"Opposite 4h/24h price directions alone cannot establish a trend reversal."},
  ];
}
