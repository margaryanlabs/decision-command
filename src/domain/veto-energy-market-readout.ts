import { ENERGY_SERIES, type EnergySymbol } from "./veto-council-energy.ts";

export type EnergyMarketReadout = {
  date: string; retrievedAt: string; spot: number; return20: number | null; range20: number | null;
  unit: string; sourceUrl: string;
};

const validDate = (date: unknown): date is string =>
  typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date) &&
  Number.isFinite(Date.parse(date + "T00:00:00Z")) &&
  new Date(date + "T00:00:00Z").toISOString().slice(0,10) === date;
function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown> : null;
}
export function parseEnergyMarketReadout(payload: unknown, symbol: EnergySymbol, now: number): EnergyMarketReadout | null {
  const root = record(payload);
  if (!root || root["ok"] !== true || root["symbol"] !== symbol || !Array.isArray(root["receipts"]) || !Number.isFinite(now)) return null;
  const spec = ENERGY_SERIES[symbol];
  const sourceUrl = "https://fred.stlouisfed.org/series/" + spec.id;
  const rows = root["receipts"].map(record);
  const find = (id: string) => {
    const matches = rows.filter(r => r?.["id"] === id);
    return matches.length === 1 ? matches[0] : null;
  };
  const spot = find("ENERGY_SPOT");
  if (!spot || spot["status"] !== "OBSERVED" || spot["source"] !== "EIA via FRED" ||
      spot["sourceUrl"] !== sourceUrl || spot["unit"] !== spec.unit || !validDate(spot["period"]) ||
      typeof spot["retrievedAt"] !== "string" || typeof spot["value"] !== "number" ||
      !Number.isFinite(spot["value"]) || (symbol !== "WTI" && spot["value"] < 0)) return null;
  const dateTime = Date.parse(spot["period"] + "T00:00:00Z");
  const retrieved = Date.parse(spot["retrievedAt"]);
  if (!Number.isFinite(retrieved) || retrieved < dateTime || retrieved > now + 60_000 ||
      dateTime > now || now - dateTime > 14 * 86400000) return null;
  const secondary = (id: string, unit: string) => {
    const row = find(id);
    return row && row["status"] === "OBSERVED" && row["source"] === spot["source"] &&
      row["sourceUrl"] === sourceUrl && row["period"] === spot["period"] && row["retrievedAt"] === spot["retrievedAt"] &&
      row["unit"] === unit && typeof row["value"] === "number" && Number.isFinite(row["value"]) &&
      (id !== "ENERGY_RANGE20" || row["value"] >= 0) ? row["value"] : null;
  };
  return { date: spot["period"], retrievedAt: spot["retrievedAt"], spot: spot["value"],
    return20: secondary("ENERGY_RETURN20", "% 20 observation return"),
    range20: secondary("ENERGY_RANGE20", spec.unit), unit: spec.unit, sourceUrl };
}
