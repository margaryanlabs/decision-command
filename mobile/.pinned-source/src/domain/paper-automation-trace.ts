/** Server-persisted PAPER autonomy attempts, never signals or authority. */
export type PaperAutomationCycle = {
  autonomy_cycle_id: string;
  symbol: string;
  mode: string;
  final_state: string;
  reasons: string[];
  data_gaps: string[];
  created_at: string;
  admission_event_ts: string;
  selected_strategy_id: string | null;
};
export type PaperAutomationTrace = { portfolio_id: string; read_at: string; cycles: PaperAutomationCycle[] };
const idPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const isObj = (o: unknown): o is Record<string, unknown> =>
  Boolean(o && typeof o === "object" && !Array.isArray(o));
function safeString(x: unknown, cap = 180): string {
  if (typeof x !== "string" || !x.length || x.length > cap) throw new Error("INVALID_PAPER_TRACE_STRING");
  return x;
}
function time(x: unknown): string {
  const t = safeString(x, 50);
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/i.test(t) ||
      !Number.isFinite(Date.parse(t))) throw new Error("INVALID_PAPER_TRACE_TIME");
  return t;
}
function stringArray(x: unknown): string[] {
  if (!Array.isArray(x) || x.length > 30) throw new Error("INVALID_PAPER_TRACE_REASONS");
  return x.map(v => safeString(v, 240));
}
export function parsePaperAutomationTrace(raw: unknown, expectedPortfolioId: string): PaperAutomationTrace {
  if (!isObj(raw) || !idPattern.test(expectedPortfolioId) || raw["portfolio_id"] !== expectedPortfolioId)
    throw new Error("PAPER_AUTOMATION_OWNER_SCOPE");
  const rows = raw["cycles"];
  if (!Array.isArray(rows) || rows.length > 25) throw new Error("INVALID_PAPER_AUTOMATION_CYCLES");
  return {
    portfolio_id: expectedPortfolioId,
    read_at: time(raw["read_at"]),
    cycles: rows.map((r: unknown) => {
      if (!isObj(r) || !idPattern.test(safeString(r["autonomy_cycle_id"],36)))
        throw new Error("INVALID_PAPER_AUTOMATION_ROW");
      return {
        autonomy_cycle_id: safeString(r["autonomy_cycle_id"],36),
        symbol: safeString(r["symbol"],24),
        mode: safeString(r["mode"],50),
        final_state: safeString(r["final_state"],40),
        reasons: stringArray(r["reasons"]),
        data_gaps: stringArray(r["data_gaps"]),
        created_at: time(r["created_at"]),
        admission_event_ts: time(r["admission_event_ts"]),
        selected_strategy_id: r["selected_strategy_id"] === null
          ? null : safeString(r["selected_strategy_id"],100),
      };
    }),
  };
}
export function explainPaperCycle(cycle: PaperAutomationCycle, ru: boolean): string {
  if (cycle.final_state === "READY")
    return ru ? "Виртуальный кандидат допущен к следующей проверке; это не подтверждение исполнения."
      : "Paper candidate passed this step; this does not confirm a fill.";
  if (cycle.reasons.some(r => r.startsWith("TRADE_ADMISSION:WAIT")))
    return ru ? "Торговая проверка VETO пока требует ожидания. Автоматические исполнения не создаются."
      : "VETO trade admission is WAIT. No automatic fill is authorized.";
  if (cycle.reasons.some(r => r.startsWith("TRADE_ADMISSION:VETO")))
    return ru ? "Проверка риска запретила виртуальный торговый кандидат."
      : "Risk admission vetoed the paper candidate.";
  if (cycle.data_gaps.length)
    return ru ? "Не хватает обязательных рыночных наблюдений." : "Required market evidence is missing.";
  return ru ? "Нет достаточных подтверждений для виртуального действия."
    : "Insufficient evidence for a paper action.";
}
