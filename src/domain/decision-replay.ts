export type ReplaySnapshot = {
  symbol: string;
  market: {
    price: number | null;
    fundingRate: number | null;
  };
  evidence: {
    coverage: number | null;
    contextCoverage: number | null;
    dataStatus: string;
  };
  models: {
    consensusDirection: number | null;
    providerCount: number;
    modelVersion: string | null;
  };
  risk: {
    safetyScore: number | null;
    safetyVerdict: string | null;
  };
  edge: {
    netEdgeBps: number | null;
    requiredEdgeBps: number | null;
  };
  decision: {
    state: string;
    confidence: number | null;
    nextTrigger: string | null;
  };
};

function finiteOrNull(value: unknown): value is number | null {
  return value === null || (typeof value === "number" && Number.isFinite(value));
}

export function isReplaySnapshot(value: unknown): value is ReplaySnapshot {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const row = value as Record<string, unknown>;
  if (typeof row["symbol"] !== "string") return false;

  const market = row["market"] as Record<string, unknown> | undefined;
  const evidence = row["evidence"] as Record<string, unknown> | undefined;
  const models = row["models"] as Record<string, unknown> | undefined;
  const risk = row["risk"] as Record<string, unknown> | undefined;
  const edge = row["edge"] as Record<string, unknown> | undefined;
  const decision = row["decision"] as Record<string, unknown> | undefined;
  if (!market || !evidence || !models || !risk || !edge || !decision) return false;

  return (
    finiteOrNull(market["price"]) &&
    finiteOrNull(market["fundingRate"]) &&
    finiteOrNull(evidence["coverage"]) &&
    finiteOrNull(evidence["contextCoverage"]) &&
    typeof evidence["dataStatus"] === "string" &&
    finiteOrNull(models["consensusDirection"]) &&
    typeof models["providerCount"] === "number" &&
    Number.isFinite(models["providerCount"]) &&
    (models["modelVersion"] === null || typeof models["modelVersion"] === "string") &&
    finiteOrNull(risk["safetyScore"]) &&
    (risk["safetyVerdict"] === null || typeof risk["safetyVerdict"] === "string") &&
    finiteOrNull(edge["netEdgeBps"]) &&
    finiteOrNull(edge["requiredEdgeBps"]) &&
    typeof decision["state"] === "string" &&
    finiteOrNull(decision["confidence"]) &&
    (decision["nextTrigger"] === null || typeof decision["nextTrigger"] === "string")
  );
}
