import type { UnifiedAccountSnapshot } from "@/domain/unified-account";
import type { LedgerSummary, ConsolidatedLedgerEvent } from "@/domain/consolidated-ledger";
import type { VenueRoutingDecision } from "@/domain/venue-routing";
import { aggregateAssetExposure, simulateVenueOutages } from "@/domain/cross-venue-risk";
import { calculateConsolidatedRisk } from "@/domain/consolidated-risk";

export type GroundedAIContext = {
  accounts: UnifiedAccountSnapshot[];
  ledgerSummary: LedgerSummary;
  events: ConsolidatedLedgerEvent[];
  routing?: VenueRoutingDecision;
  locale: "en" | "ru" | string;
};

export type GroundedAIAnswer = {
  answer: string;
  sources: string[];
  confidence: "HIGH" | "MEDIUM" | "LIMITED";
};

const usd = (v: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(v || 0);
const pct = (v: number) => `${v.toFixed(1)}%`;

function source(...items: string[]) { return [...new Set(items)]; }
function ru(ctx: GroundedAIContext) { return ctx.locale === "ru"; }

export function groundedSuggestions(locale: string) {
  return locale === "ru" ? [
    "Где сейчас самый большой риск в моём портфеле?",
    "Есть ли дублированная экспозиция между биржами?",
    "Какая биржа сейчас предпочтительнее для BTC и почему?",
    "Что происходит с моим P&L, комиссиями и funding?",
    "Что VETO не может сейчас доказать по моим данным?",
  ] : [
    "Where is the largest risk in my portfolio right now?",
    "Do I have duplicated exposure across venues?",
    "Which venue is currently preferred for BTC and why?",
    "What is happening with my P&L, fees and funding?",
    "What can VETO not prove from my current data?",
  ];
}

export function answerGroundedQuestion(question: string, ctx: GroundedAIContext): GroundedAIAnswer {
  const q = question.toLowerCase();
  const risk = calculateConsolidatedRisk(ctx.accounts);
  const assets = aggregateAssetExposure(ctx.accounts);
  const outages = simulateVenueOutages(ctx.accounts);
  const duplicates = assets.filter((a) => a.duplicateExposure);
  const largest = assets[0];
  const worstOutage = outages[0];
  const isRu = ru(ctx);

  if (!ctx.accounts.length) {
    return {
      answer: isRu
        ? "У меня пока нет подключённого account state, поэтому я не буду придумывать портфельные выводы. Подключите read-only аккаунт хотя бы одной площадки — после этого VETO сможет объяснить реальную экспозицию, маржу и концентрацию."
        : "I do not have connected account state yet, so I will not invent portfolio conclusions. Connect at least one read-only venue account and VETO can explain real exposure, margin and concentration.",
      sources: ["Connected accounts: none"],
      confidence: "LIMITED",
    };
  }

  if (/risk|риск|concentration|концентрац|portfolio/.test(q)) {
    const flags = risk.flags.length ? risk.flags.join(", ") : (isRu ? "критических флагов нет" : "no active critical flags");
    const extra = largest ? (isRu
      ? `Крупнейшая агрегированная экспозиция — ${largest.symbol}: ${usd(largest.grossUsd)} gross на ${largest.venues.length} площадк${largest.venues.length === 1 ? "е" : "ах"}.`
      : `Largest aggregated exposure is ${largest.symbol}: ${usd(largest.grossUsd)} gross across ${largest.venues.length} venue(s).`) : "";
    return {
      answer: isRu
        ? `Consolidated risk сейчас ${risk.riskLevel}. Equity ${usd(risk.equityUsd)}, gross exposure ${usd(risk.grossExposureUsd)}, gross leverage ${risk.grossLeverage.toFixed(2)}x, margin utilization ${pct(risk.marginUtilizationPct)}, venue concentration ${pct(risk.venueConcentrationPct)}. Активные флаги: ${flags}. ${extra}`
        : `Consolidated risk is ${risk.riskLevel}. Equity ${usd(risk.equityUsd)}, gross exposure ${usd(risk.grossExposureUsd)}, gross leverage ${risk.grossLeverage.toFixed(2)}x, margin utilization ${pct(risk.marginUtilizationPct)}, venue concentration ${pct(risk.venueConcentrationPct)}. Active flags: ${flags}. ${extra}`,
      sources: source("Consolidated accounts", "Consolidated Risk", largest ? "Cross-venue asset exposure" : ""),
      confidence: "HIGH",
    };
  }

  if (/duplicate|дубли|same.direction|экспоз/.test(q)) {
    if (!duplicates.length) return {
      answer: isRu
        ? "Материальной дублированной экспозиции между подключёнными площадками сейчас не обнаружено. Это вывод только по тем аккаунтам, которые реально подключены к VETO."
        : "No material duplicated exposure is currently detected across connected venues. This conclusion only covers accounts actually connected to VETO.",
      sources: ["Cross-venue asset exposure"], confidence: "HIGH",
    };
    const rows = duplicates.slice(0, 5).map((a) => `${a.symbol}: ${usd(a.grossUsd)} gross · ${a.venues.join(" / ")} · ${a.sameDirectionDuplicate ? "same-direction" : "hedged/opposed"}`);
    return {
      answer: (isRu ? "Обнаружена cross-venue экспозиция:\n" : "Cross-venue exposure detected:\n") + rows.join("\n"),
      sources: ["Cross-venue asset exposure"], confidence: "HIGH",
    };
  }

  if (/venue|бирж|route|routing|исполн|btc/.test(q) && ctx.routing) {
    const top = ctx.routing.ranked.slice(0, 4).map((r) => `${r.venue}: ${r.score}/100 · spread ${r.spreadBps.toFixed(1)}bps · latency ${r.latencyMs}ms · ${r.status}`);
    return {
      answer: isRu
        ? `Для ${ctx.routing.symbol} текущий primary route: ${ctx.routing.primary ?? "нет"}, backup: ${ctx.routing.backup ?? "нет"}. Routing ${ctx.routing.degraded ? "DEGRADED — решение требует осторожности" : "healthy"}. Рейтинг:\n${top.join("\n")}`
        : `For ${ctx.routing.symbol}, current primary route is ${ctx.routing.primary ?? "none"}, backup ${ctx.routing.backup ?? "none"}. Routing is ${ctx.routing.degraded ? "DEGRADED — decision requires caution" : "healthy"}. Ranking:\n${top.join("\n")}`,
      sources: ["Live venue quotes", "Venue routing", "Connector health"], confidence: ctx.routing.ranked.length >= 2 ? "HIGH" : "MEDIUM",
    };
  }

  if (/p&l|pnl|profit|loss|убыт|прибыл|fee|комисс|funding/.test(q)) {
    const s = ctx.ledgerSummary;
    if (!s.eventCount) return {
      answer: isRu ? "В consolidated ledger пока нет подтверждённых событий, поэтому P&L/fees/funding я не оцениваю." : "The consolidated ledger has no confirmed events yet, so I will not estimate P&L, fees or funding.",
      sources: ["Consolidated Ledger"], confidence: "LIMITED",
    };
    const venueRows = s.byVenue.map((v) => `${v.venue}: net ${usd(v.netPnlUsd)}, realized ${usd(v.realizedPnlUsd)}, fees ${usd(v.feesUsd)}, funding ${usd(v.fundingUsd)}`).join("\n");
    return {
      answer: isRu
        ? `По подтверждённому ledger: net ${usd(s.netPnlUsd)}, realized ${usd(s.realizedPnlUsd)}, fees ${usd(s.feesUsd)}, funding ${usd(s.fundingUsd)}. Событий: ${s.eventCount}.\n${venueRows}`
        : `From confirmed ledger data: net ${usd(s.netPnlUsd)}, realized ${usd(s.realizedPnlUsd)}, fees ${usd(s.feesUsd)}, funding ${usd(s.fundingUsd)}. Events: ${s.eventCount}.\n${venueRows}`,
      sources: ["Consolidated Ledger", "Venue execution history"], confidence: "HIGH",
    };
  }

  if (/outage|недоступ|откаж|инфраструкт/.test(q)) {
    return {
      answer: worstOutage
        ? (isRu
          ? `Самая крупная инфраструктурная зависимость — ${worstOutage.venue}: при outage будет затронуто ${pct(worstOutage.trappedExposurePct)} gross exposure (${usd(worstOutage.trappedExposureUsd)}), severity ${worstOutage.severity}.`
          : `Largest infrastructure dependency is ${worstOutage.venue}: an outage would affect ${pct(worstOutage.trappedExposurePct)} of gross exposure (${usd(worstOutage.trappedExposureUsd)}), severity ${worstOutage.severity}.`)
        : (isRu ? "Нет позиции для outage-модели." : "No position data is available for outage simulation."),
      sources: ["Venue outage simulation"], confidence: worstOutage ? "HIGH" : "LIMITED",
    };
  }

  if (/overtrad|поведен|behavior|эмоц|последн.*сдел|last.*trade|sharpe|expectancy|edge/.test(q)) {
    return {
      answer: isRu
        ? "Этого я сейчас не могу доказать с достаточной уверенностью. VETO не будет придумывать overtrading, Sharpe, expectancy, эмоциональное состояние или edge decay без достаточной истории и корректного behavioral/decision context."
        : "I cannot prove that with sufficient confidence right now. VETO will not invent overtrading, Sharpe, expectancy, emotional state or edge decay without sufficient history and proper behavioral/decision context.",
      sources: ["Data confidence boundary"], confidence: "LIMITED",
    };
  }

  return {
    answer: isRu
      ? `Я могу доказательно отвечать по текущим данным: consolidated risk (${risk.riskLevel}), cross-venue exposure, venue outage concentration, routing и подтверждённый ledger. Для вопроса «${question}» сейчас недостаточно структурированного evidence, поэтому я не буду додумывать ответ.`
      : `From current evidence I can answer about consolidated risk (${risk.riskLevel}), cross-venue exposure, venue outage concentration, routing and confirmed ledger. For “${question}”, there is not enough structured evidence yet, so I will not fabricate an answer.`,
    sources: ["Evidence boundary"], confidence: "LIMITED",
  };
}
