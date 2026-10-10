/**
 * VETO RESEARCH ARENA / historical-only synchronized multi-model simulation.
 * Equal initial virtual capital, same candles, same clock, same fee/slippage
 * policy. Models are DEMONSTRATION RULES, not scientific Frontier discoveries.
 * This module has no network, exchange, auth, storage or trade-bot authority.
 */
import {
  advanceReplay,createPaperReplay,replayMetrics,
  type ReplayBar,type ReplaySession,type ReplayStrategy,
} from "./paper-replay.ts";

export const ARENA_STRATEGIES=[
  "sma","breakout","mean-reversion","buy-hold","cash",
] as const satisfies readonly ReplayStrategy[];
export type ArenaStrategy=typeof ARENA_STRATEGIES[number];
export type ArenaSourceClass="SYNTHETIC_DEMONSTRATION"|"PUBLIC_EXCHANGE_CANDLES_UNVERIFIED";
export const ARENA_PROTOCOL="VETO-ARENA-HISTORICAL-V02" as const;

export type ArenaState={
  protocol:typeof ARENA_PROTOCOL;
  experimentalStatus:"HISTORICAL_REPLAY_NOT_VALIDATED";
  dataStatus:ArenaSourceClass;
  source:string;
  capitalUsd:number;
  feeBps:number;
  slippageBps:number;
  sessions:Record<ArenaStrategy,ReplaySession>;
};

export function createArena(
  bars:readonly ReplayBar[],capitalUsd=1000,source="SYNTHETIC / EDUCATION",
  options:{feeBps?:number;slippageBps?:number;dataStatus?:ArenaSourceClass}={},
):ArenaState{
  const feeBps=options.feeBps??10,slippageBps=options.slippageBps??5;
  if(typeof source!=="string"||!source.trim()||source.length>240)throw new Error("Invalid source label");
  const dataStatus=options.dataStatus??"SYNTHETIC_DEMONSTRATION";
  if(!["SYNTHETIC_DEMONSTRATION","PUBLIC_EXCHANGE_CANDLES_UNVERIFIED"].includes(dataStatus))
    throw new Error("Unknown source category");
  const create=(strategy:ArenaStrategy)=>createPaperReplay(bars,capitalUsd,source,{strategy,feeBps,slippageBps});
  return {
    protocol:ARENA_PROTOCOL,experimentalStatus:"HISTORICAL_REPLAY_NOT_VALIDATED",
    dataStatus,source,capitalUsd,feeBps,slippageBps,
    sessions:{
      sma:create("sma"),breakout:create("breakout"),
      "mean-reversion":create("mean-reversion"),
      "buy-hold":create("buy-hold"),cash:create("cash"),
    },
  };
}

function verifyArena(s:ArenaState){
  const main=s.sessions.sma,ptr=main.pointer;
  if(s.protocol!==ARENA_PROTOCOL||s.experimentalStatus!=="HISTORICAL_REPLAY_NOT_VALIDATED")
    throw new Error("Unknown arena protocol");
  for(const id of ARENA_STRATEGIES){
    const x=s.sessions[id];
    if(x.pointer!==ptr||x.startUsd!==s.capitalUsd||x.strategy!==id||
      x.feeBps!==s.feeBps||x.slippageBps!==s.slippageBps||
      x.bars.length!==main.bars.length||
      x.bars[ptr]?.time!==main.bars[ptr]?.time)
      throw new Error("Arena models lost synchronization");
  }
}
export function advanceArena(s:ArenaState,count=1):ArenaState{
  if(!Number.isInteger(count)||count<1||count>250)throw new Error("Invalid arena step count");
  verifyArena(s);
  let next=s;
  for(let j=0;j<count;j++){
    if(next.sessions.sma.pointer>=next.sessions.sma.bars.length-1)break;
    next={...next,sessions:{
      sma:advanceReplay(next.sessions.sma,true),
      breakout:advanceReplay(next.sessions.breakout,true),
      "mean-reversion":advanceReplay(next.sessions["mean-reversion"],true),
      "buy-hold":advanceReplay(next.sessions["buy-hold"],true),
      cash:advanceReplay(next.sessions.cash,true),
    }};
  }
  verifyArena(next);
  return next;
}

export function arenaResults(s:ArenaState){
  verifyArena(s);
  const results=ARENA_STRATEGIES.map(id=>{
    const session=s.sessions[id],metrics=replayMetrics(session);
    const exits=session.fills.filter(f=>f.side==="SELL");
    return {
      id,metrics,feesUsd:session.feesUsd,realizedUsd:session.realizedUsd,
      closedExits:exits.length,winningExits:exits.filter(f=>f.realizedUsd>0).length,
      exposureUsd:session.quantity*session.bars[session.pointer]!.close,
      equityCurve:session.curve.map(point=>point.equityUsd),
    };
  });
  // A leaderboard by observed virtual net return is not evidence of outperformance.
  return results.sort((a,b)=>b.metrics.netPct-a.metrics.netPct);
}

export function arenaSnapshot(s:ArenaState){
  verifyArena(s);
  const main=s.sessions.sma;
  const data={
    protocol:s.protocol,
    methodology:"historical next-close simulated fills; fee and adverse slippage; no live forward, no validated alpha",
    scientificAuthority:false as const,
    researchStatus:s.experimentalStatus,
    dataStatus:s.dataStatus,
    source:s.source,
    startTimeUtc:new Date(main.bars[main.startIndex]!.time).toISOString(),
    lastReplayedUtc:new Date(main.bars[main.pointer]!.time).toISOString(),
    capitalUsd:s.capitalUsd,feeBps:s.feeBps,slippageBps:s.slippageBps,
    barsAvailable:main.bars.length,barsReplayed:main.pointer-main.startIndex,
    results:arenaResults(s).map(row=>({
      strategy:row.id,netPct:row.metrics.netPct,
      equityUsd:row.metrics.equityUsd,drawdownPct:row.metrics.drawdownPct,
      feesUsd:row.feesUsd,fillCount:row.metrics.tradeCount,
      closedExits:row.closedExits,winningExits:row.winningExits,
    })),
    executions:ARENA_STRATEGIES.map(id=>({
      strategy:id,simulatedFills:s.sessions[id].fills,
      equitySeries:s.sessions[id].curve,
    })),
  };
  return data;
}
