export type ChartHelixMarker = {
  key: string;
  market: string;
  time: number;
  capturedAt: number;
  action: string;
  decision: string | null;
  version: string | null;
  reason: string | null;
  paperNet: number | null;
};

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}
const safeText = (value: unknown) =>
  typeof value === "string" && value.trim() ? value.slice(0, 400) : null;

/** The original HELIX_PAPER_V1 worker records Binance USD-M market observations. */
export function readChartHelixMarker(input: {
  id: string;
  symbol: string;
  market: string;
  exchangeAt: string;
  capturedAt: string;
  event: unknown;
}): ChartHelixMarker | null {
  if (
    !["BTC", "ETH", "SOL"].includes(input.symbol) ||
    input.market !== "BINANCE:USDM:" + input.symbol + "USDT"
  )
    return null;
  const event = record(input.event);
  const decision = record(event?.["decision"]);
  const receipt = record(event?.["receipt"]);
  const fill = record(event?.["modeledFill"]);
  const action = event?.["action"];
  const time = Date.parse(input.exchangeAt);
  const capturedAt = Date.parse(input.capturedAt);
  if (
    event?.["protocol"] !== "HELIX_PAPER_V1" ||
    event["mode"] !== "FORWARD_PAPER_ONLY" ||
    event["rateKind"] !== "PUBLISHED_LAST_FUNDING_RATE_PROXY" ||
    typeof action !== "string" ||
    !["WAIT", "OPEN", "CLOSE", "RISK_HALT"].includes(action) ||
    !Number.isSafeInteger(time) ||
    !Number.isSafeInteger(capturedAt) ||
    time <= 0 ||
    time > capturedAt ||
    receipt?.["depthExchangeTime"] !== time ||
    receipt["capturedAt"] !== capturedAt
  )
    return null;
  const net = fill?.["netPnlUsd"];
  return {
    key: input.id,
    market: input.market,
    time,
    capturedAt,
    action,
    decision: safeText(decision?.["state"]),
    version: safeText(decision?.["version"]),
    reason: safeText(event["reason"]) ?? safeText(decision?.["reason"]),
    paperNet: typeof net === "number" && Number.isFinite(net) ? net : null,
  };
}
