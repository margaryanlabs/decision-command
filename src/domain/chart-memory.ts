/** Browser-local, user-created observations. NOT a signed historical ledger.
 * Treat stored JSON as untrusted, and never silently drop unknown records.
 */
export type ChartMemoryObservation = {
  id: string;
  symbol: "BTC" | "ETH" | "SOL";
  interval: "5m" | "15m" | "1h" | "4h" | "1d";
  lastClosedAt: number;
  lastPrice: number | null;
  capturedAt: number;
  note: "LOCAL_ONLY";
  direction: "UP" | "DOWN" | "RANGE" | null;
  supports: number[];
  resistances: number[];
};

export const MAX_CHART_MEMORY_OBSERVATIONS = 12;
const symbols = new Set(["BTC", "ETH", "SOL"]);
const intervals = new Set(["5m", "15m", "1h", "4h", "1d"]);
const directions = new Set(["UP", "DOWN", "RANGE"]);
const fields = new Set([
  "id",
  "symbol",
  "interval",
  "lastClosedAt",
  "lastPrice",
  "capturedAt",
  "note",
  "direction",
  "supports",
  "resistances",
]);
const finitePositive = (n: unknown): n is number =>
  typeof n === "number" && Number.isFinite(n) && n > 0;

export function isChartMemoryObservation(input: unknown): input is ChartMemoryObservation {
  if (!input || typeof input !== "object" || Array.isArray(input)) return false;
  const v = input as Record<string, unknown>;
  return (
    Object.keys(v).every((field) => fields.has(field)) &&
    typeof v["id"] === "string" &&
    v["id"].length > 0 &&
    v["id"].length <= 250 &&
    symbols.has(String(v["symbol"])) &&
    intervals.has(String(v["interval"])) &&
    v["note"] === "LOCAL_ONLY" &&
    finitePositive(v["lastClosedAt"]) &&
    Number.isSafeInteger(v["lastClosedAt"]) &&
    finitePositive(v["capturedAt"]) &&
    Number.isSafeInteger(v["capturedAt"]) &&
    v["capturedAt"] >= v["lastClosedAt"] &&
    (v["lastPrice"] === null || finitePositive(v["lastPrice"])) &&
    (v["direction"] === null || directions.has(String(v["direction"]))) &&
    Array.isArray(v["supports"]) &&
    v["supports"].length <= 4 &&
    v["supports"].every(finitePositive) &&
    Array.isArray(v["resistances"]) &&
    v["resistances"].length <= 4 &&
    v["resistances"].every(finitePositive)
  );
}

/** Fail closed for *any* incompatible entry, duplicate, or oversize archive.
 * A truncated/filtering read followed by a write could destroy user evidence.
 */
export function isChartMemoryArchive(input: unknown): input is ChartMemoryObservation[] {
  if (!Array.isArray(input) || input.length > MAX_CHART_MEMORY_OBSERVATIONS) return false;
  const ids = new Set<string>();
  for (const row of input) {
    if (!isChartMemoryObservation(row) || ids.has(row.id)) return false;
    ids.add(row.id);
  }
  return true;
}
