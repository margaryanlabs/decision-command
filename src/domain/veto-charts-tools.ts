import {
  answerChartQuestion,
  classifyChartQuestion,
  type ChartAnswer,
} from "./veto-charts-assistant.ts";
import { computeDecisionDelta } from "./veto-charts-decision-delta.ts";
import {
  buildChartScenarios,
  type ChartContext,
  type ChartIntelligenceObject,
  type ChartLayer,
} from "./veto-charts-workspace.ts";

export type ChartUIAction =
  | { type: "HIGHLIGHT_OBJECT"; contextKey: string; objectId: string }
  | { type: "OPEN_REPLAY"; contextKey: string; closeTime: number }
  | { type: "SET_LAYERS"; contextKey: string; layers: ChartLayer[] };
export type ChartToolCall =
  | { name: "market_snapshot" | "structure" | "scenarios" | "find_bos" }
  | { name: "object_evidence"; objectId: string }
  | { name: "compare_history"; barsBack: 12 | 24 | 48 }
  | { name: "highlight_object"; objectId: string }
  | { name: "open_replay"; closeTime: number }
  | { name: "set_layers"; layers: ChartLayer[] }
  | { name: "compare_timeframes"; interval: string };
const LAYERS: ChartLayer[] = ["levels", "trendlines", "structure", "pivots", "fibonacci", "ema"];
/** Runtime boundary for a future server LLM adapter. Unknown tools, code and trades are rejected. */
export function parseChartToolCall(value: unknown): ChartToolCall | null {
  if (!value || typeof value !== "object" || !("name" in value)) return null;
  const v = value as Record<string, unknown>;
  const exact = (...keys: string[]) => Object.keys(v).every((k) => ["name", ...keys].includes(k));
  if (
    ["market_snapshot", "structure", "scenarios", "find_bos"].includes(String(v["name"])) &&
    exact()
  )
    return v as ChartToolCall;
  if (
    ["object_evidence", "highlight_object"].includes(String(v["name"])) &&
    typeof v["objectId"] === "string" &&
    exact("objectId")
  )
    return v as ChartToolCall;
  if (
    v["name"] === "compare_history" &&
    [12, 24, 48].includes(Number(v["barsBack"])) &&
    typeof v["barsBack"] === "number" &&
    exact("barsBack")
  )
    return v as ChartToolCall;
  if (
    v["name"] === "open_replay" &&
    typeof v["closeTime"] === "number" &&
    Number.isFinite(v["closeTime"]) &&
    exact("closeTime")
  )
    return v as ChartToolCall;
  if (
    v["name"] === "set_layers" &&
    Array.isArray(v["layers"]) &&
    v["layers"].length <= 6 &&
    v["layers"].every((l) => LAYERS.includes(l)) &&
    exact("layers")
  )
    return v as ChartToolCall;
  if (v["name"] === "compare_timeframes" && typeof v["interval"] === "string" && exact("interval"))
    return v as ChartToolCall;
  return null;
}
export function validChartAction(action: ChartUIAction, context: ChartContext): boolean {
  if (action.contextKey !== context.key || context.status !== "READY") return false;
  if (action.type === "HIGHLIGHT_OBJECT")
    return context.objects.some((o) => o.id === action.objectId);
  if (action.type === "OPEN_REPLAY")
    return context.result.rows.some(
      (c, i) => i >= 0 && c.closeTime === action.closeTime && c.closeTime <= context.asOf,
    );
  return action.layers.length <= 6 && action.layers.every((l) => LAYERS.includes(l));
}
export function runChartTool(
  call: ChartToolCall,
  context: ChartContext,
): { data: unknown; action: ChartUIAction | null } {
  const none = (data: unknown) => ({ data, action: null });
  if (context.status !== "READY") return none({ status: context.status, available: false });
  switch (call.name) {
    case "market_snapshot":
      return none({
        asset: context.asset,
        interval: context.interval,
        asOf: context.asOf,
        priceType: "LAST_CLOSED_CANDLE",
        price: context.result.latestPrice,
        source: "Hyperliquid",
      });
    case "structure":
      return none(context.structure);
    case "object_evidence":
      return none(context.objects.find((o) => o.id === call.objectId) ?? { available: false });
    case "find_bos":
      return none(context.objects.filter((o) => o.type === "BOS" || o.type === "SHIFT_CANDIDATE"));
    case "scenarios":
      return none(buildChartScenarios(context));
    case "compare_history":
      return none(
        computeDecisionDelta(context.result.rows, context.interval, context.asOf, call.barsBack),
      );
    case "compare_timeframes":
      return none({
        available: false,
        reason: "A separately fetched and validated target-timeframe snapshot is required.",
        requestedInterval: call.interval,
      });
    default: {
      const action: ChartUIAction =
        call.name === "highlight_object"
          ? { type: "HIGHLIGHT_OBJECT", contextKey: context.key, objectId: call.objectId }
          : call.name === "open_replay"
            ? { type: "OPEN_REPLAY", contextKey: context.key, closeTime: call.closeTime }
            : { type: "SET_LAYERS", contextKey: context.key, layers: call.layers };
      return validChartAction(action, context)
        ? { data: { available: true }, action }
        : none({ available: false, reason: "Invalid or obsolete context" });
    }
  }
}
export type EvidenceReply = {
  legacy: ChartAnswer;
  contextKey: string;
  objectIds: string[];
  tools: string[];
  conclusion: string;
  evidence: string[];
  limits: string;
  action: ChartUIAction | null;
};
const number = (v: number) =>
  new Intl.NumberFormat("en-US", { maximumFractionDigits: 4 }).format(v);
export function explainChartObject(object: ChartIntelligenceObject, ru: boolean): string[] {
  return [
    ...object.anchors.map(
      (p, i) =>
        `${ru ? "Опора" : "Anchor"} ${i + 1}: ${number(p.price)} · ${new Date(p.time).toISOString()}`,
    ),
    `${ru ? "Подтверждён" : "Confirmed"}: ${new Date(object.confirmedAt).toISOString()}`,
    `${ru ? "Свечей доказательств" : "Evidence candles"}: ${object.evidence.length} · ${object.source}`,
  ];
}
export function answerWorkspaceQuestion(
  question: string,
  context: ChartContext,
  ru: boolean,
): EvidenceReply {
  const legacy = answerChartQuestion(
    question,
    context.result,
    context.asset,
    context.interval,
    ru,
    context.structure,
  );
  legacy.evidence.status = context.status;
  if (context.status !== "READY") legacy.action = null;
  const intent = classifyChartQuestion(question);
  const selected = context.objects.find((o) => o.id === context.selectedId);
  const targeted =
    selected && /почему|опор|эт[аоу]|объяс|why|this|anchor|explain/iu.test(question)
      ? selected
      : context.objects.find((o) =>
          intent === "trendline"
            ? o.type === "TRENDLINE"
            : intent === "break"
              ? o.type === "BOS" || o.type === "SHIFT_CANDIDATE"
              : intent === "fibonacci"
                ? o.type === "FIBONACCI"
                : intent === "support" || intent === "resistance"
                  ? o.geometry.kind === "zone" && o.geometry.side === intent
                  : false,
        );
  const ready = context.status === "READY";
  const limits = ru
    ? "Ограниченный Evidence Assistant: LLM не подключена. Приоритет отображения не является вероятностью. Срез состоит только из закрытых свечей."
    : "Limited Evidence Assistant: no LLM connected. Display priority is not an outcome probability. Closed-bar snapshot only.";
  return {
    legacy,
    contextKey: context.key,
    objectIds: ready && targeted ? [targeted.id] : [],
    tools:
      ready && targeted
        ? ["market_snapshot", "object_evidence"]
        : [
            "market_snapshot",
            intent === "delta"
              ? "compare_history"
              : intent === "scenario"
                ? "scenarios"
                : "structure",
          ],
    conclusion: !ready
      ? ru
        ? `Анализ недоступен: ${context.status}`
        : `Analysis unavailable: ${context.status}`
      : targeted
        ? `${targeted.type} · ${targeted.state}`
        : legacy.title,
    evidence: !ready ? [] : targeted ? explainChartObject(targeted, ru) : legacy.lines,
    limits,
    action:
      ready && targeted
        ? { type: "HIGHLIGHT_OBJECT", contextKey: context.key, objectId: targeted.id }
        : null,
  };
}
