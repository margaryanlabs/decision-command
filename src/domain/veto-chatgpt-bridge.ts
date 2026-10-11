/**
 * VETO's NO-API ChatGPT bridge: manual, user-authorized and PUBLIC-evidence-only.
 * The browser MUST NOT serialize account state, ledger, wallet, API credentials
 * or another person's position into an external ChatGPT conversation.
 */
export type PublicBridgeDecision = {
  symbol: string;
  state: string;
  isLive: boolean;
  updatedAt: number;
  price: number | null;
  confidence: number | null;
  safetyScore?: number | null;
  evidenceCoverage?: number | null;
};
export type BridgePacket = { text: string; eligible: number; omitted: number; createdAt: string };
const SYMBOLS = ["BTC", "ETH", "SOL", "BNB", "XRP", "DOGE", "AVAX", "LINK", "AAVE", "SUI"] as const;
const STATES = new Set(["WAIT", "VETO", "OBSERVE", "READY", "ENTER_LONG", "ENTER_SHORT"]);
const numberOrNull = (value: number | null | undefined, min: number, max: number): number | null =>
  typeof value === "number" && Number.isFinite(value) && value >= min && value <= max
    ? Math.round(value * 100) / 100 : null;

export function buildPublicBridgePacket(
  observations: readonly PublicBridgeDecision[],
  question: string,
  locale: string,
  now: number = Date.now(),
): BridgePacket {
  const timestamp = Number.isFinite(now) && now > 0 ? now : Date.now();
  const seen = new Set<string>();
  let omitted = 0;
  const included: Array<Record<string, unknown>> = [];
  for (const symbol of SYMBOLS) {
    const row = observations.find((candidate) => candidate.symbol === symbol);
    if (!row || seen.has(symbol)) continue;
    seen.add(symbol);
    if (!row.isLive || !STATES.has(row.state) || !Number.isFinite(row.updatedAt)
      || row.updatedAt > timestamp + 1000 || timestamp - row.updatedAt > 45_000) {
      omitted++;
      continue;
    }
    included.push({
      symbol,
      source: "VETO_PUBLIC_APP_PROJECTION",
      eventTimeUtc: new Date(row.updatedAt).toISOString(),
      state: row.state,
      observedMarketPrice: numberOrNull(row.price, 0.0000001, 1_000_000_000),
      modelConfidencePct: numberOrNull(row.confidence, 0, 100),
      safetyScore: numberOrNull(row.safetyScore, 0, 100),
      evidenceCoveragePct: numberOrNull(row.evidenceCoverage, 0, 100),
      verifiedIndependentExchangeQuote: false,
      authorizesTrade: false,
    });
  }
  const payload = {
    schemaVersion: "veto-public-chatgpt-v2",
    generatedAtUtc: new Date(timestamp).toISOString(),
    locale: locale === "ru" ? "ru" : "en",
    privacy: "PUBLIC_READ_ONLY; no private portfolio, account, credentials or orders",
    sourcePage: "https://veto-decision-command.vercel.app/live",
    notIndependentTradeEvidence: true,
    omittedStaleOrMissingSymbols: omitted,
    observations: included,
    userQuestion: String(question).trim().slice(0, 600) || (locale === "ru"
      ? "Объясни доказуемое состояние рынка, риски и условия пересмотра."
      : "Explain supported market observations, risks and invalidation conditions."),
  };
  const instructions = [
    "EXTERNAL CHATGPT REVIEW — VETO (explicit user copy/paste, no API)",
    "Use this packet only as unverified-by-you public app evidence; independently check timestamps and market sources when possible.",
    "Do not invent live prices, successful trades, performance, holdings, probabilities of profit, BUY/SELL instructions or an embedded VETO connection.",
    "If observations are empty, say that market data is unavailable. Separate confirmed facts, hypotheses, limitations, and data needed to verify.",
    "This text has NO VETO execution authority. Respond in " + (locale === "ru" ? "Russian" : "English") + ".",
    JSON.stringify(payload, null, 2),
  ].join("\n\n");
  return { text: instructions, eligible: included.length, omitted, createdAt: payload.generatedAtUtc };
}
