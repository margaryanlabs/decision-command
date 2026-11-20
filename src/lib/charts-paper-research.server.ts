import "@tanstack/react-start/server-only";
import { fetchCandles, fetchOrderBook } from "../data/market/market-intelligence";
import {
  latestResearchClose, observeResearchMarket, RESEARCH_COST_BPS, RESEARCH_STEP,
  RESEARCH_SYMBOLS, settleResearchMarket, type ResearchResult, type ResearchSymbol,
} from "../domain/charts-paper-research";
import { vetoChartsOwnerStorageConfig } from "./veto-charts-auth.server";

const table = "vc_paper_research_observations";
const fields = "symbol,close_ms,entry_ms,book_ms,spread_bps,regime,decision,reason,close_price,captured_at,entry_price,exit_price,baseline_bps,filtered_bps";
const chartsResearchOrigin = "https://vetointelligence.com/market-research";
const enabled = () => process.env["VETO_CHARTS_PAPER_RESEARCH_ENABLED"] === "true" &&
  process.env["RENDER_SERVICE_ID"] === "srv-dbqctpl6e07s73eri20g";

async function records(query: URLSearchParams, method = "GET", data?: object, prefer?: string) {
  const config = vetoChartsOwnerStorageConfig();
  if (!config) throw Error("PAPER_RESEARCH_STORAGE_CONFIG");
  const response = await fetch(config.url + "/rest/v1/" + table + "?" + query, {
    method, signal: AbortSignal.timeout(8_000), redirect: "error",
    headers: {
      apikey: config.secret,
      ...(config.secret.startsWith("eyJ") ? {Authorization: "Bearer " + config.secret} : {}),
      "Content-Type": "application/json",
      ...(prefer ? { Prefer: prefer } : {}),
    },
    ...(data ? {body: JSON.stringify(data)} : {}),
  });
  if (!response.ok) throw Error("PAPER_RESEARCH_STORAGE_HTTP_" + response.status);
  if (response.status === 204) return [];
  const payload: unknown = await response.json();
  if (!Array.isArray(payload) || payload.length > 40) throw Error("PAPER_RESEARCH_STORAGE_PAYLOAD");
  return payload as ResearchResult[];
}

const recent = (symbol: ResearchSymbol, limit: number) => records(new URLSearchParams({
  select: fields, symbol: "eq." + symbol, order: "close_ms.desc", limit: String(limit),
}));

function telegramSettings() {
  const token = process.env["VETO_CHARTS_RESEARCH_TELEGRAM_TOKEN"];
  const chatId = process.env["VETO_CHARTS_RESEARCH_TELEGRAM_CHAT_ID"];
  return process.env["VETO_CHARTS_RESEARCH_TELEGRAM_ENABLED"] === "true" &&
    token && /^[0-9]{5,16}:[A-Za-z0-9_-]{30,}$/.test(token) &&
    chatId && /^-?[0-9]{5,20}$/.test(chatId) ? {token, chatId} : null;
}

async function notifyDecisionTransition(record: ResearchResult, old: ResearchResult | undefined) {
  const settings = telegramSettings();
  if (!settings || !old || old.close_ms >= record.close_ms ||
      old.decision === record.decision || record.close_ms - old.close_ms > RESEARCH_STEP * 2)
    return;
  const reason = {
    UP_TREND: "Восходящий режим",
    DOWN_TREND: "Нисходящий режим",
    RANGE: "Боковой режим",
    WIDE_SPREAD: "Спред шире 12 б. п.",
  }[record.reason];
  try {
    const response = await fetch("https://api.telegram.org/bot" + settings.token + "/sendMessage", {
      method: "POST", signal: AbortSignal.timeout(6_000), redirect: "error",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify({
        chat_id: settings.chatId,
        text: "VETO Paper Research · "+record.symbol+"\n"+old.decision+" → "+record.decision+
          "\n"+reason+" · Hyperliquid 5M\n"+chartsResearchOrigin+"\nБумажное наблюдение.",
        link_preview_options: {is_disabled: true},
      }),
    });
    const body: unknown = await response.json();
    const delivered = response.ok && typeof body === "object" && body !== null &&
      "ok" in body && body.ok === true;
    console.info("VETO_PAPER_RESEARCH_TELEGRAM", record.symbol, delivered ? "DELIVERED" : "UNCONFIRMED");
  } catch {
    // A failed response can follow real delivery. Do not resend this transition.
    console.info("VETO_PAPER_RESEARCH_TELEGRAM", record.symbol, "UNCONFIRMED");
  }
}

async function takeMarketObservation(symbol: ResearchSymbol, close: number) {
  const [rows, history] = await Promise.all([
    fetchCandles(symbol, "5m", 90, AbortSignal.timeout(8_000)), recent(symbol, 16),
  ]);
  let settled = 0;
  for (const record of history) {
    if (record.entry_price != null) continue;
    const outcome = settleResearchMarket(record, rows, Date.now());
    if (!outcome) continue;
    const changed = await records(new URLSearchParams({
      select: "symbol,close_ms", symbol: "eq." + symbol, close_ms: "eq." + record.close_ms,
      entry_price: "is.null",
    }), "PATCH", outcome, "return=representation");
    settled += changed.length;
  }
  if (history[0]?.close_ms === close) return {captured: false, settled, complete: true};

  const book = await fetchOrderBook(symbol, AbortSignal.timeout(8_000));
  const observation = observeResearchMarket(symbol, rows, book, Date.now());
  if (!observation || observation.close_ms !== close)
    return {captured: false, settled, complete: false};
  const saved = await records(new URLSearchParams({
    on_conflict: "symbol,close_ms", select: fields,
  }), "POST", observation, "resolution=ignore-duplicates,return=representation");
  if (saved[0]) await notifyDecisionTransition(saved[0], history[0]);
  return {captured: saved.length === 1, settled, complete: true};
}

export function startChartsPaperResearch() {
  if (!enabled()) return;
  let running = false;
  const completed = new Map<ResearchSymbol, number>();
  async function tick() {
    if (running) return;
    running = true;
    try {
      const close = latestResearchClose(Date.now());
      await Promise.all(RESEARCH_SYMBOLS.map(async symbol => {
        if (completed.get(symbol) === close) return;
        try {
          const result = await takeMarketObservation(symbol, close);
          if (result.complete) completed.set(symbol, close);
          if (result.captured || result.settled)
            console.info("VETO_PAPER_RESEARCH_TICK", symbol, JSON.stringify(result));
        } catch (error) {
          const reason = error instanceof Error && /^PAPER_RESEARCH_STORAGE_[A-Z0-9_]+$/.test(error.message)
            ? error.message : "SOURCE_UNAVAILABLE";
          console.warn("VETO_PAPER_RESEARCH_RETRY", symbol, reason);
        }
      }));
    } finally {
      running = false;
    }
  }
  console.info("VETO_PAPER_RESEARCH_STARTED", RESEARCH_SYMBOLS.join(","), telegramSettings() ? "TELEGRAM_ON" : "TELEGRAM_OFF");
  void tick();
  setInterval(() => void tick(), 20_000).unref();
}

export async function readChartsPaperResearch() {
  if (!enabled()) return null;
  const observedAt = Date.now();
  const markets = await Promise.all(RESEARCH_SYMBOLS.map(async symbol => {
    const rows = await recent(symbol, 12);
    const latest = rows[0];
    return {
      symbol, state: latest && latest.close_ms >= latestResearchClose(observedAt) - RESEARCH_STEP
        ? "CURRENT" as const : latest ? "STALE" as const : "PENDING" as const,
      rows,
    };
  }));
  return { observedAt, markets, roundTripCostBps: RESEARCH_COST_BPS, authorizesTrade: false };
}
