import { createServerFn } from "@tanstack/react-start";
import { fetchPublicReadModelRows } from "@/lib/public-read-model";
import { PRODUCTION_DECISION_SYMBOLS, isProductionDecisionSymbol } from "@/domain/instrument-identity";
import { projectEngineReadOnly,type EngineReadRows,type EngineReadOnlyPacket } from "@/domain/veto-engine-readonly";
import type { RuntimeHealth } from "@/data/intelligence/use-runtime-health";
import type { MarketStateSnapshot } from "@/data/intelligence/use-market-state";
import type { MarketSafetySnapshot } from "@/data/intelligence/use-market-safety";
import type { TradeAdmissionSnapshot } from "@/data/intelligence/use-trade-admission";
import type { MultimodelConsensusRow } from "@/data/intelligence/use-multimodel-live";

/**
 * Single public READ-ONLY bridge shared by all symbols. Only published
 * PostgREST views are read with the existing publishable key / RLS.
 * No service role, arbitrary table name, RPC, signed Telegram identity,
 * model execution, order endpoint, mutations or caller-provided URLs.
 */
const queries={
  runtime:"/veto_runtime_health_latest?select=worker_id,heartbeat_at,status&order=heartbeat_at.desc&limit=2",
  state:"/veto_market_state_latest?select=symbol,event_ts,market_state,data_quality_score,data_quality_status&order=event_ts.desc&limit=25",
  safety:"/veto_market_safety_latest?select=symbol,event_ts,verdict,safety_score&order=event_ts.desc&limit=25",
  admission:"/veto_trade_admission_latest?select=symbol,direction,event_ts,action,score,confidence,evidence_coverage,model_version,expires_at,hard_vetoes,review_reasons,reevaluate_when,factors&order=event_ts.desc&limit=30",
  consensus:"/veto_multimodel_consensus_latest?select=instrument_id,observed_at,state,disagreement_score,active_providers&order=observed_at.desc&limit=25",
} as const;
const read=<T>(path:string)=>fetchPublicReadModelRows<T>(path,new AbortController().signal);
let cached:{until:number;rows:EngineReadRows}|null=null;
let pending:Promise<EngineReadRows>|null=null;
async function readEngineRows():Promise<EngineReadRows>{
  if(cached&&cached.until>Date.now())return cached.rows;
  if(pending)return pending;
  // The common pressure governor limits concurrent source requests. Cache
  // negative responses too, so an offline Supabase never causes a stampede.
  const job=(async()=>{
    const [runtime,state,safety,admission,consensus]=await Promise.allSettled([
      read<RuntimeHealth>(queries.runtime),read<MarketStateSnapshot>(queries.state),
      read<MarketSafetySnapshot>(queries.safety),read<TradeAdmissionSnapshot>(queries.admission),
      read<MultimodelConsensusRow>(queries.consensus),
    ]);
    const rows:EngineReadRows={
      runtime:runtime.status==="fulfilled"?runtime.value:null,
      state:state.status==="fulfilled"?state.value:null,
      safety:safety.status==="fulfilled"?safety.value:null,
      admission:admission.status==="fulfilled"?admission.value:null,
      consensus:consensus.status==="fulfilled"?consensus.value:null,
    };
    cached={until:Date.now()+15_000,rows};
    return rows;
  })();
  pending=job;
  try{return await job;}
  finally{pending=null;}
}
export const getVetoEngineReadOnly=createServerFn({method:"GET"})
 .validator((raw:{symbol:string})=>{
    const symbol=typeof raw?.symbol==="string"?raw.symbol.toUpperCase():"";
    return {symbol:isProductionDecisionSymbol(symbol)?symbol:""};
 })
 .handler(async({data}):Promise<EngineReadOnlyPacket>=>{
    if(!data.symbol||!PRODUCTION_DECISION_SYMBOLS.some(s=>s===data.symbol))
      throw new Error("ENGINE_SYMBOL_NOT_ALLOWED");
    const rows=await readEngineRows();
    return projectEngineReadOnly(data.symbol,rows,Date.now());
 });
