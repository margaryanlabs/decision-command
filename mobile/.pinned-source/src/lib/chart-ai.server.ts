import "@tanstack/react-start/server-only";
import {
  parseChartToolRequest,
  runChartTool,
  type ChartToolRequest,
} from "../domain/chart-analyst-tools";
import { chartContextKey, type ChartContext } from "../domain/chart-intelligence";

/** Server integration seam. No browser API key, eval, orders, URLs or client-supplied market values. */
export async function prepareChartAIRequest(args: {
  question: string;
  principalId: string | null;
  requestedTools: ChartToolRequest[];
  resolveAuthorizedContext: (principalId: string) => Promise<ChartContext>;
}) {
  if (typeof args.principalId !== "string" || !args.principalId)
    return { status: "AUTH_REQUIRED" as const };
  if (
    typeof args.question !== "string" ||
    !args.question.trim() ||
    args.question.length > 1000 ||
    !Array.isArray(args.requestedTools) ||
    args.requestedTools.length > 8
  )
    return { status: "INVALID_REQUEST" as const };
  const verifiedTools = args.requestedTools.map((tool) => parseChartToolRequest(tool));
  if (verifiedTools.some((tool) => tool === null))
    return { status: "INVALID_REQUEST" as const };
  const context = await args.resolveAuthorizedContext(args.principalId);
  return {
    status: "PROVIDER_NOT_CONNECTED" as const,
    contextKey: chartContextKey(context),
    tools: verifiedTools.map((request) => ({
      name: request!.name,
      result: runChartTool(request!, context),
    })),
    outputContract: ["conclusion", "evidenceIds", "limitations", "proposedTypedAction"] as const,
  };
}
