/**
 * Inspectable VETO same-venue peer controls.
 * These are descriptive future price comparisons, NOT trading P&L,
 * independent samples, confidence in an AI prediction, or causal alpha.
 */
export const DISCOVERY_PROTOCOLS = ["PRICE_DISLOCATION","FUNDING_PRESSURE","HIGH_TURNOVER"] as const;
export type Protocol = typeof DISCOVERY_PROTOCOLS[number];
export type ResearchCase = {
  id: string; pattern: string; symbol: string;
  registered_at: string; target_at: string;
};
export type ResearchOutcome = {
  hypothesis_id: string; status: "SUPPORTED"|"NOT_SUPPORTED"|"MISSING_FUTURE_QUOTE";
  assessed_at: string; hypothesis_move_pct: number|null;
};
export type PeerBenchmark = {
  hypothesis_id: string; evaluation: "PAIRED"|"INSUFFICIENT_PEERS";
  baseline_peer_count: number; matched_peer_count: number;
  peer_median_move_pct: number|null; target_move_pct: number;
  relative_move_pct: number|null; assessed_at: string;
};
export type RateInterval = { fraction: number; low: number; high: number };
export type ResearchScorecard = {
  pattern: Protocol|"ALL";
  registered: number; pending: number; observed: number; supported: number; unsupported: number;
  missing: number; paired: number; insufficientPeers: number;
  /** Conditional on observed follow-ups. Not a win probability or alpha. */
  observedSupport: RateInterval|null;
  /** Fraction with future price, excluding not-yet-matured PENDING. */
  followupCoverage: number|null;
  /** Gross source-price excess vs same-time baseline-eligible peers. */
  medianExcessMovePct: number|null;
  /** Not enough evidence even when descriptive metrics are visible. */
  independentValidated: false;
};

const finite = (x: number): boolean => Number.isFinite(x);
function median(values: number[]): number|null {
  if (!values.length || !values.every(finite)) return null;
  const ordered=[...values].sort((a,b)=>a-b);
  const mid=Math.floor(ordered.length/2);
  return ordered.length%2 ? ordered[mid]! : (ordered[mid-1]!+ordered[mid]!)/2;
}
/** Wilson binomial descriptive range, 95%; NOT a proof of independently sampled alpha. */
export function wilson95(supported: number, observed: number): RateInterval|null {
  if (!Number.isInteger(supported) || !Number.isInteger(observed) || observed <= 0
    || supported < 0 || supported > observed) return null;
  const p=supported/observed, z=1.959963984540054, zz=z*z;
  const denominator=1+zz/observed;
  const center=(p+zz/(2*observed))/denominator;
  const half=z*Math.sqrt(p*(1-p)/observed+zz/(4*observed*observed))/denominator;
  return {fraction:p,low:Math.max(0,center-half),high:Math.min(1,center+half)};
}
export function summarizeDiscoveryResearch(
  cases: readonly ResearchCase[], outcomes: readonly ResearchOutcome[],
  benchmarks: readonly PeerBenchmark[],
): ResearchScorecard[] {
  const outcomeMap=new Map(outcomes.map(row=>[row.hypothesis_id,row]));
  const peerMap=new Map(benchmarks.map(row=>[row.hypothesis_id,row]));
  const unique = [...new Map(cases.filter(item=>item?.id && typeof item.id==="string")
    .map(item=>[item.id,item])).values()];
  const summarize=(pattern:Protocol|"ALL"):ResearchScorecard=>{
    let pending=0,observed=0,supported=0,unsupported=0,missing=0,paired=0,insufficientPeers=0;
    const excess:number[]=[];
    const matching=unique.filter(row=>pattern==="ALL"||row.pattern===pattern);
    for(const row of matching){
      const outcome=outcomeMap.get(row.id);
      if(!outcome){pending++;continue;}
      if(outcome.status==="MISSING_FUTURE_QUOTE"){missing++;continue;}
      if(outcome.status!=="SUPPORTED"&&outcome.status!=="NOT_SUPPORTED"){pending++;continue;}
      observed++;
      if(outcome.status==="SUPPORTED")supported++;else unsupported++;
      const control=peerMap.get(row.id);
      if(control?.evaluation==="PAIRED" && control.matched_peer_count>=8 &&
        typeof control.relative_move_pct==="number" && finite(control.relative_move_pct)){
        paired++;
        excess.push(control.relative_move_pct);
      }else if(control?.evaluation==="INSUFFICIENT_PEERS"){
        insufficientPeers++;
      }
    }
    return {
      pattern,registered:matching.length,pending,observed,supported,unsupported,missing,
      paired,insufficientPeers,
      observedSupport:observed>=30?wilson95(supported,observed):null,
      followupCoverage:(observed+missing)>0?observed/(observed+missing):null,
      medianExcessMovePct:median(excess),independentValidated:false,
    };
  };
  return [summarize("ALL"),...DISCOVERY_PROTOCOLS.map(summarize)];
}
