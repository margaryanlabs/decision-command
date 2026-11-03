import "@tanstack/react-start/server-only";
import {
  analyzeAutoChart,
  AUTO_CHART_INTERVALS,
  type AutoChartInterval,
} from "@/domain/auto-chart-analysis";
import { analyzeChartStructure } from "@/domain/veto-charts-structure";
import {
  buildChartObjects,
  type ChartAsset,
  type ChartContext,
} from "@/domain/veto-charts-workspace";
import {
  parseChartToolCall,
  runChartTool,
  type ChartToolCall,
  type ChartUIAction,
} from "@/domain/veto-charts-tools";
import { fetchCandles } from "@/data/market/market-intelligence";

/** Server-only provider port. No provider credentials or endpoint are shipped to the browser. */
export type ChartAIProvider = {
  respond: (input: {
    question: string;
    context: Pick<ChartContext, "asset" | "interval" | "asOf" | "status" | "selectedId">;
    observations: unknown[];
    policy: string;
  }) => Promise<{ text?: string; toolCalls?: unknown[] }>;
};
export type ChartAIRequest = {
  asset: ChartAsset;
  interval: AutoChartInterval;
  asOf: number;
  question: string;
  selectedId: string | null;
};
const POLICY =
  "Use only tool observations. Answer: conclusion, evidence IDs, limitations, available action. Distinguish last closed price from live quote and reconstructed history from saved forecasts. Never invent prices, probabilities, sources or trading authority. UI actions are suggestions; no arbitrary code or order tools exist.";

/** Not a public endpoint: authentication/rate limits belong to the hosting adapter before provider connection. */
export async function prepareChartAIResponse(request: ChartAIRequest, provider?: ChartAIProvider) {
  if (!provider)
    return {
      status: "PROVIDER_UNAVAILABLE" as const,
      mode: "EVIDENCE_ASSISTANT" as const,
      text: null,
      actions: [],
    };
  const now = Date.now();
  if (
    !["BTC", "ETH", "SOL"].includes(request.asset) ||
    !Object.hasOwn(AUTO_CHART_INTERVALS, request.interval) ||
    !Number.isFinite(request.asOf) ||
    request.asOf > now ||
    typeof request.question !== "string" ||
    request.question.length > 350
  )
    throw new Error("INVALID_CHART_AI_REQUEST");
  // Never trust a client-provided price, indicator or object registry.
  const rows = await fetchCandles(request.asset, request.interval, 240);
  const result = analyzeAutoChart(rows, request.interval, request.asOf);
  const structure = analyzeChartStructure(result);
  const context: ChartContext = {
    key: `${request.asset}:${request.interval}:${result.lastCloseTime}`,
    asset: request.asset,
    interval: request.interval,
    asOf: request.asOf,
    status: result.status,
    replaying: true,
    result,
    structure,
    objects: buildChartObjects(request.asset, request.interval, result, structure),
    selectedId: request.selectedId,
  };
  if (context.status !== "READY")
    return { status: context.status, mode: "EVIDENCE_ASSISTANT" as const, text: null, actions: [] };
  const observations: unknown[] = [runChartTool({ name: "market_snapshot" }, context).data];
  const actions: ChartUIAction[] = [];
  for (let round = 0; round < 3; round++) {
    const reply = await provider.respond({
      question: request.question,
      context,
      observations,
      policy: POLICY,
    });
    if (!reply.toolCalls?.length)
      return {
        status: "GROUNDED_PROVIDER_DRAFT" as const,
        mode: "SERVER_PROVIDER" as const,
        text: reply.text?.slice(0, 6000) ?? null,
        actions,
        evidenceIds: context.objects.map((o) => o.id),
      };
    if (reply.toolCalls.length > 8) throw new Error("CHART_AI_TOOL_BUDGET");
    for (const raw of reply.toolCalls) {
      const call: ChartToolCall | null = parseChartToolCall(raw);
      if (!call) throw new Error("UNSUPPORTED_CHART_TOOL");
      const output = runChartTool(call, context);
      observations.push({ tool: call, result: output.data });
      if (output.action) actions.push(output.action);
    }
  }
  return {
    status: "TOOL_BUDGET_REACHED" as const,
    mode: "EVIDENCE_ASSISTANT" as const,
    text: null,
    actions: [],
  };
}
