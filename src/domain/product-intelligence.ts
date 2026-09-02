import type { DecisionProjection } from "./decision-presentation.ts";

export const CAPITAL_NODES = [
  "CASH_USD",
  "STABLECOINS",
  "CRYPTO_SPOT",
  "CRYPTO_DERIVATIVES",
  "DEFI",
  "GOLD",
  "TREASURIES",
  "EQUITIES",
  "COMMODITIES",
] as const;
export type CapitalEdge = {
  source: string;
  target: string;
  pressure: number;
  quality: number;
  observations: number;
  sources: string[];
  expires_at: string;
};
export type WorldEvent = {
  id: string;
  title: string;
  latitude: number;
  longitude: number;
  category: string;
  severity: string;
  source: string;
  url: string;
  confidence: number;
  known_at: string;
  verified_at: string;
  event_at: string;
  expires_at: string;
  assets: string[];
  channels: string[];
  relationship: "POTENTIAL_EXPOSURE_NOT_CAUSAL_PROOF";
};
export type ProductContext = {
  version: "product-context-v1";
  scope: "PUBLIC_MARKET";
  authority: "CONTEXT_ONLY";
  observed_at: string;
  expires_at: string;
  fingerprint: string;
  capital: CapitalEdge[];
  world: WorldEvent[];
};
const record = (x: unknown): x is Record<string, unknown> =>
  !!x && typeof x === "object" && !Array.isArray(x);
const text = (x: unknown, max = 240): x is string =>
  typeof x === "string" && x.length > 0 && x.length <= max;
const num = (x: unknown, low: number, high: number): x is number =>
  typeof x === "number" && Number.isFinite(x) && x >= low && x <= high;
const list = (x: unknown, max: number, width = 160): x is string[] =>
  Array.isArray(x) && x.length <= max && x.every((item) => text(item, width));
const date = (x: unknown): number =>
  typeof x === "string" && /(Z|[+-]\d{2}:\d{2})$/.test(x) ? Date.parse(x) : NaN;
export function publicSourceUrl(x: unknown): x is string {
  if (!text(x, 2048)) return false;
  try {
    const u = new URL(x);
    return (
      u.protocol === "https:" &&
      !!u.hostname &&
      !u.username &&
      !u.password &&
      !u.search
    );
  } catch {
    return false;
  }
}

/** Validate again in the browser as cached context expires. Unknown fields never pass through. */
export function parseProductContext(
  raw: unknown,
  now: number,
): ProductContext | null {
  if (
    !record(raw) ||
    !Number.isFinite(now) ||
    raw["version"] !== "product-context-v1" ||
    raw["scope"] !== "PUBLIC_MARKET" ||
    raw["authority"] !== "CONTEXT_ONLY" ||
    !text(raw["fingerprint"], 64) ||
    !/^[a-f0-9]{64}$/.test(raw["fingerprint"]) ||
    !Number.isFinite(date(raw["observed_at"])) ||
    date(raw["observed_at"]) > now ||
    now - date(raw["observed_at"]) > 300_000 ||
    !(
      date(raw["expires_at"]) > now &&
      date(raw["expires_at"]) <= date(raw["observed_at"]) + 300_000
    ) ||
    !Array.isArray(raw["capital"]) ||
    raw["capital"].length > 81 ||
    !Array.isArray(raw["world"]) ||
    raw["world"].length > 500
  )
    return null;
  const capital: CapitalEdge[] = [];
  const world: WorldEvent[] = [];
  const edges = new Set<string>(),
    ids = new Set<string>();
  for (const e of raw["capital"]) {
    if (
      !record(e) ||
      !text(e["source"]) ||
      !text(e["target"]) ||
      !CAPITAL_NODES.some((n) => n === e["source"]) ||
      !CAPITAL_NODES.some((n) => n === e["target"]) ||
      e["source"] === e["target"] ||
      !num(e["pressure"], 0, 1) ||
      !num(e["quality"], 70, 100) ||
      !num(e["observations"], 1, 10_000) ||
      !Number.isInteger(e["observations"]) ||
      !list(e["sources"], 50, 120) ||
      !e["sources"].length ||
      !Number.isFinite(date(e["expires_at"])) ||
      date(e["expires_at"]) > date(raw["expires_at"])
    )
      return null;
    const key = e["source"] + ":" + e["target"];
    if (edges.has(key)) return null;
    edges.add(key);
    if (date(e["expires_at"]) > now)
      capital.push({
        source: e["source"],
        target: e["target"],
        pressure: e["pressure"],
        quality: e["quality"],
        observations: e["observations"],
        sources: e["sources"],
        expires_at: e["expires_at"] as string,
      });
  }
  for (const e of raw["world"]) {
    if (
      !record(e) ||
      !text(e["id"], 64) ||
      !/^[a-f0-9]{64}$/.test(e["id"]) ||
      ids.has(e["id"]) ||
      !text(e["title"]) ||
      !text(e["category"], 60) ||
      !text(e["source"], 120) ||
      !publicSourceUrl(e["url"]) ||
      !num(e["latitude"], -90, 90) ||
      !num(e["longitude"], -180, 180) ||
      !num(e["confidence"], 0, 1) ||
      !["LOW", "MEDIUM", "HIGH", "CRITICAL"].includes(String(e["severity"])) ||
      !list(e["assets"], 50, 32) ||
      !e["assets"].length ||
      !list(e["channels"], 8) ||
      e["relationship"] !== "POTENTIAL_EXPOSURE_NOT_CAUSAL_PROOF" ||
      !Number.isFinite(date(e["event_at"])) ||
      !(
        date(e["known_at"]) <= date(e["verified_at"]) &&
        date(e["verified_at"]) <= now
      ) ||
      now - date(e["verified_at"]) > 86400_000 ||
      !(date(e["expires_at"]) <= date(e["verified_at"]) + 86400_000)
    )
      return null;
    ids.add(e["id"]);
    if (date(e["expires_at"]) > now)
      world.push({
        id: e["id"],
        title: e["title"],
        category: e["category"],
        source: e["source"],
        url: e["url"],
        severity: e["severity"] as string,
        latitude: e["latitude"],
        longitude: e["longitude"],
        confidence: e["confidence"],
        known_at: e["known_at"] as string,
        verified_at: e["verified_at"] as string,
        event_at: e["event_at"] as string,
        expires_at: e["expires_at"] as string,
        assets: e["assets"],
        channels: e["channels"],
        relationship: e["relationship"],
      });
  }
  return {
    version: "product-context-v1",
    scope: "PUBLIC_MARKET",
    authority: "CONTEXT_ONLY",
    observed_at: raw["observed_at"] as string,
    expires_at: raw["expires_at"] as string,
    fingerprint: raw["fingerprint"],
    capital,
    world,
  };
}

export type PortfolioInput = {
  equity: number;
  observedAt: number;
  positions: { symbol: string; signedNotional: number }[];
};
export function portfolioScenario(
  account: PortfolioInput | null,
  symbol: string,
  signedNotional: number,
  now: number,
  limits: { grossLeverage: number; assetConcentration: number },
) {
  if (
    !account ||
    !num(account.equity, 0.01, 1e15) ||
    !num(now - account.observedAt, 0, 120_000) ||
    !num(signedNotional, -1e15, 1e15) ||
    !num(limits.grossLeverage, 0.01, 100) ||
    !num(limits.assetConcentration, 0.001, 100) ||
    !symbol ||
    account.positions.some(
      (p) => !text(p.symbol, 32) || !num(p.signedNotional, -1e15, 1e15),
    )
  )
    return null;
  const gross = account.positions.reduce(
    (s, p) => s + Math.abs(p.signedNotional),
    0,
  );
  const assetGross = account.positions
    .filter((p) => p.symbol === symbol)
    .reduce((s, p) => s + Math.abs(p.signedNotional), 0);
  const net = account.positions
    .filter((p) => p.symbol === symbol)
    .reduce((s, p) => s + p.signedNotional, 0);
  // Additional-position scenario: never assume an opposing order closes an existing leg.
  const after = gross + Math.abs(signedNotional),
    afterAsset = assetGross + Math.abs(signedNotional);
  const capacity = Math.max(
    0,
    Math.min(
      limits.grossLeverage * account.equity - gross,
      limits.assetConcentration * account.equity - assetGross,
    ),
  );
  return {
    grossBefore: gross / account.equity,
    grossAfter: after / account.equity,
    concentrationBefore: assetGross / account.equity,
    concentrationAfter: afterAsset / account.equity,
    netAfter: (net + signedNotional) / account.equity,
    maximumAdditionalNotional: capacity,
    state:
      Math.abs(signedNotional) > capacity
        ? "LIMIT_EXCEEDED"
        : "WITHIN_SCENARIO_LIMITS",
    authority: "SCENARIO_ONLY" as const,
  };
}

export type UserLimits = {
  tradesToday: number;
  maxTrades: number;
  lossPct: number;
  maxLossPct: number;
  notional: number;
  maxNotional: number;
  cooldown: boolean;
};
export function userRiskPreview(input: UserLimits) {
  if (
    ![input.tradesToday, input.maxTrades].every(Number.isInteger) ||
    !num(input.tradesToday, 0, 100000) ||
    !num(input.maxTrades, 1, 100000) ||
    !num(input.lossPct, 0, 10000) ||
    !num(input.maxLossPct, 0.01, 100) ||
    !num(input.notional, 0, 1e15) ||
    !num(input.maxNotional, 0.01, 1e15) ||
    typeof input.cooldown !== "boolean"
  )
    return {
      state: "UNAVAILABLE",
      reasons: ["INVALID_USER_INPUT"],
      authority: "SELF_REPORTED_PREVIEW",
    };
  const reasons = [];
  if (input.tradesToday >= input.maxTrades)
    reasons.push("USER_DAILY_TRADE_LIMIT");
  if (input.lossPct >= input.maxLossPct) reasons.push("USER_DAILY_LOSS_LIMIT");
  if (input.notional > input.maxNotional)
    reasons.push("USER_POSITION_SIZE_LIMIT");
  if (input.cooldown) reasons.push("USER_COOLDOWN_ACTIVE");
  return {
    state: reasons.length ? "VETO_PREVIEW" : "WITHIN_USER_LIMITS",
    reasons,
    authority: "SELF_REPORTED_PREVIEW",
  };
}

export function answerDecisionQuestion(
  question: string,
  decision: DecisionProjection,
  context: ProductContext | null,
  now: number,
  ru: boolean,
) {
  const q = question.trim().toLowerCase();
  const source = decision.evidenceId ? [decision.evidenceId] : [];
  const reply = (answer: string, sources = source) => ({
    answer,
    sources,
    confidence: "LIMITED" as const,
  });
  if (!q || q.length > 1000)
    return reply(
      ru
        ? "Введите вопрос длиной до 1000 символов."
        : "Enter a question of up to 1000 characters.",
      [],
    );
  if (/buy|sell|execute|order|купи|продай|исполни|размести/.test(q))
    return reply(
      ru
        ? "Я объясняю evidence и не размещаю сделки."
        : "I explain evidence and cannot place orders.",
      [],
    );
  if (/world|событ|мир|geopolit/.test(q)) {
    const current = parseProductContext(context, now);
    const events =
      current?.world.filter((e) => e["assets"].includes(decision.symbol)) ?? [];
    return reply(
      events.length
        ? events
            .slice(0, 5)
            .map(
              (e) =>
                `${e["title"]} · ${e["severity"]}\n${e["channels"].join(" → ")}`,
            )
            .join("\n\n")
        : ru
          ? "Нет свежих подтверждённых мировых событий для выбранного актива. Это не означает отсутствие риска."
          : "No fresh verified world events for the selected asset. This does not mean risk is absent.",
      events.map((e) => e["url"]),
    );
  }
  if (/capital|flow|капитал|поток/.test(q)) {
    const current = parseProductContext(context, now);
    return reply(
      current?.capital.length
        ? current.capital
            .map(
              (e) =>
                `${e["source"]} → ${e["target"]}: ${e["pressure"].toFixed(2)} pressure`,
            )
            .join("\n")
        : ru
          ? "Подтверждённых потоков капитала пока нет."
          : "Verified capital-flow observations are unavailable.",
      current ? [current.fingerprint] : [],
    );
  }
  if (
    decision.state === "UNAVAILABLE" ||
    !decision.evidenceId ||
    now < decision.observedAt ||
    now - decision.observedAt > 30_000 ||
    (decision.expiresAt !== null && now >= decision.expiresAt)
  )
    return reply(
      ru
        ? "Решение отсутствует или устарело. Нужен новый снимок движка."
        : "The decision is unavailable or stale. A new engine snapshot is required.",
      [],
    );
  if (/confidence|уверен|вероят|probab/.test(q))
    return reply(
      (ru ? "Evidence confidence: " : "Evidence confidence: ") +
        (decision.confidence === null
          ? "—"
          : `${decision.confidence.toFixed(0)}/100`) +
        (ru
          ? ". Это не вероятность прибыли."
          : ". This is not a probability of profit."),
    );
  if (/change|trigger|пересмотр|измен|услов/.test(q))
    return reply(
      decision.triggers.length
        ? decision.triggers.join("\n")
        : ru
          ? "Движок не опубликовал условия пересмотра."
          : "The engine has not published reconsideration conditions.",
    );
  if (/why|почему|решени|decision|объяс|explain|veto|wait/.test(q))
    return reply(
      `${decision.symbol} · ${decision.state}\n${decision.reasonCodes.length ? decision.reasonCodes.join("\n") : decision.summaryCode}`,
    );
  return reply(
    ru
      ? "Могу объяснить решение, confidence, условия пересмотра, мировые события или потоки капитала. Для другого вопроса нет структурированного evidence."
      : "Ask about the decision, confidence, reconsideration, world events or capital flows. Other questions have no structured evidence here.",
    [],
  );
}
