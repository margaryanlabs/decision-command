import { usePublicEvidence } from "@/data/intelligence/use-public-evidence";
import {
  parsePublicQualityProof, parsePublicEdgeProof, parsePublicDecisionTrace,
  type RawQualityRow, type RawEdgeRow,
} from "@/domain/public-proof-of-intelligence";

type RawTrace = {
  proof_slug: string;
  symbol: string;
  observed_at: string;
  decision: string;
  event_kind: string;
  summary_code: string;
  model_version: string | null;
};
const AVAILABLE_SYMBOLS = ["BTC","ETH","SOL","XRP","BNB","AVAX","DOGE","SUI","LINK","AAVE"];
export function usePublicProofOfIntelligence(symbol: string) {
  const chosen = AVAILABLE_SYMBOLS.includes(symbol) ? symbol : "BTC";
  const qualitySource = usePublicEvidence<RawQualityRow>(
    "/veto_decision_quality_latest?select=scope_key,computed_at,model_version,sample_status,n_closed_loop,overall_score,methodology_version,weaknesses,baseline_comparison&scope_key=eq.GLOBAL&limit=1",
    60_000,
  );
  const edgeSource = usePublicEvidence<RawEdgeRow>(
    "/veto_proof_edge_latest?select=model_version,generated_at,horizon,sample_size,verdict,expectancy_bps,profit_factor&order=generated_at.desc&limit=1",
    60_000,
  );
  const tracesSource = usePublicEvidence<RawTrace>(
    `/veto_live_decision_history?select=proof_slug,symbol,observed_at,decision,event_kind,summary_code,model_version&symbol=eq.${chosen}&order=observed_at.desc&limit=16`,
    30_000,
  );
  return {
    quality: parsePublicQualityProof(qualitySource.rows[0]),
    edge: parsePublicEdgeProof(edgeSource.rows[0]),
    traces: tracesSource.rows.map(parsePublicDecisionTrace).filter((v)=>v !== null),
    transports: { quality: qualitySource.transport, edge: edgeSource.transport, history: tracesSource.transport },
    symbols: AVAILABLE_SYMBOLS,
  };
}
