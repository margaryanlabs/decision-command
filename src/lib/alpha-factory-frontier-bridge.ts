/**
 * Compatibility bridge for reviewed Financial Frontier scientific cycle artifacts.
 * Artifacts are user-supplied and therefore UNTRUSTED; this parser cannot
 * approve, execute, or even instantiate trading strategies.
 *
 * Contract matches the proposed_next_question envelope in Frontier Lab PR #449.
 */
export interface ImportedQuestion {
  parentCycle: string;
  candidateId: string;
  parentHypothesis: string;
  researchQuestion: string;
  requiredEvidence: string;
  falsification: string;
  state: "UNVERIFIED_LOCAL_PROPOSAL";
  tradeAuthority: "NONE";
}
function plain(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function boundedText(value: unknown, label: string, max = 1200): string {
  if (typeof value !== "string" || !value.trim() || value.length > max) {
    throw new Error("Invalid " + label + " in research artifact");
  }
  return value.trim();
}
function id(value: unknown, label: string): string {
  const result = boundedText(value, label, 128);
  if (!/^[0-9a-f]{64}$/i.test(result)) throw new Error("Malformed " + label);
  return result.toLowerCase();
}
export function importFrontierScientificCycle(value: unknown): ImportedQuestion {
  if (!plain(value) || !plain(value["identity"]) || !plain(value["proposed_next_question"])) {
    throw new Error("Unsupported Financial Frontier artifact");
  }
  const identity = value["identity"];
  const question = value["proposed_next_question"];
  if (identity["orchestrator"] !== "financial-frontier-bounded-discovery-v0.2" ||
      value["scientific_authority"] !== "RESEARCH_ONLY" ||
      value["production_decision"] !== "BLOCKED" ||
      question["no_trade_authority"] !== true ||
      question["approval_required"] !== true ||
      question["status"] !== "PROPOSED_UNVERIFIED_NOT_EXECUTABLE" ||
      (Array.isArray(value["discoveries"]) && value["discoveries"].length > 0)) {
    throw new Error("Source is not a blocked, non-executable scientific proposal");
  }
  return {
    parentCycle: id(value["cycle_id"], "cycle ID"),
    candidateId: id(question["candidate_id"], "question ID"),
    parentHypothesis: boundedText(question["parent_hypothesis_id"], "parent hypothesis", 128),
    researchQuestion: boundedText(question["question"], "research question"),
    requiredEvidence: boundedText(question["required_next_evidence"], "evidence requirements"),
    falsification: boundedText(question["falsification"], "falsification criterion"),
    state: "UNVERIFIED_LOCAL_PROPOSAL",
    tradeAuthority: "NONE",
  };
}
