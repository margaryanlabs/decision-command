/**
 * V171 — compatibility audit, NOT a persisted Decision-to-Paper relationship.
 *
 * V170 local research IDs and V140 server tick IDs are DIFFERENT ID spaces.
 * A same-symbol, similar timestamp or similar strategy name is never enough
 * to assert that a research hypothesis caused a Paper execution.
 *
 * This module receives owner/public-observer-scoped V140 evidence from an
 * already authorized caller. It neither fetches nor modifies a portfolio.
 */
import {verifyV170ResearchReceipt,type V170ResearchReceipt} from "./veto-charts-v170-research-evidence.ts";
import {parseV140PaperDecisionChain,type PaperDecisionChain} from "./veto-charts-v140-paper-chain.ts";

export type V171LinkStatus=
  |"INVALID_LOCAL_RESEARCH_RECEIPT"
  |"SERVER_PAPER_CHAIN_UNAVAILABLE"
  |"INVALID_SERVER_PAPER_CHAIN"
  |"DIFFERENT_MARKET"
  |"DIFFERENT_VENUE"
  |"UNLINKED_RESEARCH_AND_PAPER";

export type V171PaperLinkAudit={
  kind:"VETO_CHARTS_V171_RESEARCH_PAPER_COMPARISON";
  status:V171LinkStatus;
  researchDecisionId:string|null;
  paperRunId:string|null;
  paperSymbol:string|null;
  paperStrategy:string|null;
  localResearchSha256:string|null;
  localResearchProtocol:string|null;
  identityCompatible:boolean;
  // Never infer these from V140 records. They are only allowed after
  // a new server-verified prospective association is independently proven.
  hasPersistedDecisionPaperLink:false;
  paperExecutionId:null;
  paperOutcomeId:null;
  attributablePaperPnlUsd:null;
  claimedPaperOrderAuthority:false;
  claimedLiveOrderAuthority:false;
  ownerAttestationVerified:false;
  linkEvidenceState:"NOT_CONNECTED";
};

const uuid=(x:unknown):x is string=>
  typeof x==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
const safe=(x:unknown):x is string=>typeof x==="string"&&x.length>0&&x.length<=120;

/**
 * Treat an authenticated V140 response as a read-only server observation,
 * NEVER as proof of an originating V170 decision. The caller is responsible
 * for owner auth, read scope and session continuity around the RPC call.
 */
export async function auditV171ResearchPaperRelationship({
  localReceipt,rawPaperChain,expectedPaperRunId,publicObserver,
}:{
  localReceipt:unknown;
  rawPaperChain:unknown;
  expectedPaperRunId:string|null;
  publicObserver:boolean;
}):Promise<V171PaperLinkAudit>{
  const result=(status:V171LinkStatus,extras?:{
    receipt?:V170ResearchReceipt;
    chain?:PaperDecisionChain;
    compatible?:boolean;
  }):V171PaperLinkAudit=>({
    kind:"VETO_CHARTS_V171_RESEARCH_PAPER_COMPARISON",
    status,
    researchDecisionId:extras?.receipt?.decisionId??null,
    paperRunId:extras?.chain?.paper_run_id??null,
    paperSymbol:extras?.chain?.symbol??null,
    paperStrategy:extras?.chain?.strategy??null,
    localResearchSha256:extras?.receipt?.sha256??null,
    localResearchProtocol:extras?.receipt?.evaluation.protocol??null,
    identityCompatible:extras?.compatible===true,
    hasPersistedDecisionPaperLink:false,
    paperExecutionId:null,
    paperOutcomeId:null,
    attributablePaperPnlUsd:null,
    claimedPaperOrderAuthority:false,
    claimedLiveOrderAuthority:false,
    ownerAttestationVerified:false,
    linkEvidenceState:"NOT_CONNECTED",
  });
  try{
    if(!await verifyV170ResearchReceipt(localReceipt))
      return result("INVALID_LOCAL_RESEARCH_RECEIPT");
    const receipt=localReceipt as V170ResearchReceipt;
    if(rawPaperChain===null || rawPaperChain===undefined)
      return result("SERVER_PAPER_CHAIN_UNAVAILABLE",{receipt});
    if(!uuid(expectedPaperRunId) || typeof publicObserver!=="boolean")
      return result("INVALID_SERVER_PAPER_CHAIN",{receipt});
    const chain=parseV140PaperDecisionChain(rawPaperChain,expectedPaperRunId,publicObserver);
    if(!chain || !safe(chain.strategy))
      return result("INVALID_SERVER_PAPER_CHAIN",{receipt});
    if(chain.symbol!==receipt.input.symbol)
      return result("DIFFERENT_MARKET",{receipt,chain});
    // The existing V140 Paper agent's venue is Hyperliquid-only. A Binance
    // research result cannot be attributed to this run even if base BTC/ETH
    // and timestamps happen to match.
    if(receipt.input.instrumentId!=="HYPERLIQUID:PERP:"+receipt.input.symbol)
      return result("DIFFERENT_VENUE",{receipt,chain});
    // V140's declared `has_chart_scenario_link:false` is binding.
    // Also MOMENTUM/BREAKOUT strings are different versioned algorithms.
    return result("UNLINKED_RESEARCH_AND_PAPER",{receipt,chain,compatible:true});
  }catch{
    return result("INVALID_LOCAL_RESEARCH_RECEIPT");
  }
}
