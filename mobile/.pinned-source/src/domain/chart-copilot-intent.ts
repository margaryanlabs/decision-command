export const ASSET_COPILOT_INTENTS = [
  "delta", "structure", "support", "resistance", "risk", "trendline", "fibonacci", "break", "help",
] as const;

export type AssetCopilotIntent = (typeof ASSET_COPILOT_INTENTS)[number];

export function readAssetCopilotIntent(value: unknown): AssetCopilotIntent | null {
  if (!value || typeof value !== "object" || Object.keys(value).length !== 1) return null;
  const intent = (value as { intent?: unknown }).intent;
  return ASSET_COPILOT_INTENTS.find(option => option === intent) ?? null;
}

export const ASSET_COPILOT_QUESTION_LIMIT = 240;

export function readAssetCopilotQuestion(value: Record<string, unknown> | null) {
  if (!value || Object.keys(value).length !== 1 || typeof value["question"] !== "string") return null;
  const question = value["question"].trim();
  return question && question.length <= ASSET_COPILOT_QUESTION_LIMIT ? question : null;
}

/** Read only the enum returned by the structured classifier. */
export function readAssetCopilotResponse(value: unknown): AssetCopilotIntent | null {
  if (!value || typeof value !== "object") return null;
  const response = value as { status?: unknown; output?: unknown };
  if (response.status !== "completed" || !Array.isArray(response.output) || response.output.length > 8) return null;
  const messages = response.output.filter(item => item?.type === "message" && item.role === "assistant");
  if (messages.length !== 1 || !Array.isArray(messages[0].content) || messages[0].content.length !== 1)
    return null;
  const item = messages[0].content[0];
  if (item?.type !== "output_text" || typeof item.text !== "string" || item.text.length > 250) return null;
  try { return readAssetCopilotIntent(JSON.parse(item.text)); }
  catch { return null; }
}
