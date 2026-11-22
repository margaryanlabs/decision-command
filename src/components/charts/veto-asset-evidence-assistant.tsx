import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { Candle } from "@/data/market/market-intelligence";
import { analyzeAutoChart } from "@/domain/auto-chart-analysis";
import { answerChartQuestion } from "@/domain/veto-charts-assistant";
import { analyzeChartStructure } from "@/domain/veto-charts-structure";
import { compareChartMarket } from "@/domain/chart-market-comparison";
import { chartLinkForMarketContext } from "@/domain/veto-charts-v74-market-links";
import { ASSET_COPILOT_QUESTION_LIMIT, readAssetCopilotIntent, type AssetCopilotIntent } from "@/domain/chart-copilot-intent";
import { vetoChartsSupabase } from "@/lib/veto-charts-identity";
import { formatVetoPrice } from "@/domain/veto-price-format";

const AI_QUESTIONS: Record<AssetCopilotIntent, string> = {
  delta: "what changed", structure: "structure", support: "support", resistance: "resistance",
  risk: "risk", trendline: "trendline", fibonacci: "fibonacci", break: "show BOS", help: "",
};
const aiEnabled = import.meta.env["VITE_VETO_CHART_COPILOT_ENABLED"] === "true";

export function VetoAssetEvidenceAssistant({ rows, asOf, symbol, source, hours, fresh, ru }: {
  rows: Candle[]; asOf: number; symbol: string; source: string; hours: 24 | 168; fresh: boolean; ru: boolean;
}) {
  const id = useId();
  const [question, setQuestion] = useState("");
  const [submitted, setSubmitted] = useState<string | null>(null);
  const [ai, setAi] = useState<"idle" | "loading" | "applied" | "fallback">("idle");
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);

  function useRules(text: string) {
    active.current?.abort();
    active.current = null;
    setAi("idle");
    setSubmitted(text);
  }

  async function askWithAi() {
    const text = question.trim();
    if (!fresh || !text || active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setAi("loading");
    try {
      const session = await vetoChartsSupabase()?.auth.getSession();
      if (!session?.data.session || controller.signal.aborted) throw new Error("AUTH_REQUIRED");
      const response = await fetch("/api/charts-asset-copilot", {
        method: "POST", cache: "no-store", credentials: "omit",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + session.data.session.access_token },
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]),
        body: JSON.stringify({ question: text }),
      });
      const intent = response.ok ? readAssetCopilotIntent(await response.json()) : null;
      if (!intent) throw new Error("PROVIDER_UNAVAILABLE");
      if (!controller.signal.aborted) {
        setSubmitted(AI_QUESTIONS[intent]);
        setAi("applied");
      }
    } catch {
      if (!controller.signal.aborted) {
        setSubmitted(text);
        setAi("fallback");
      }
    } finally {
      if (active.current === controller) active.current = null;
    }
  }
  const result = useMemo(() => analyzeAutoChart(rows, "1h", asOf), [rows, asOf]);
  const structure = useMemo(() => analyzeChartStructure(result), [result]);
  const prompts = ru ? ["Что изменилось?", "Где поддержка?", "Какая структура?"] : ["What changed?", "Where is support?", "What is the structure?"];
  const answer = submitted !== null && fresh ? answerChartQuestion(submitted, result, symbol, "1h", ru, structure) : null;
  const change = answer?.intent === "delta" ? compareChartMarket(rows, asOf, hours) : null;
  const number = new Intl.NumberFormat(ru ? "ru-RU" : "en-GB", { maximumFractionDigits: 2 });
  return <section className="ve-asset-assistant" data-asset-copilot aria-label={ru ? "Помощник по данным" : "Evidence assistant"}>
    <h4>{ru ? "Спросите о рынке" : "Ask about this market"}</h4>
    <p>{ru ? "Ответы по правилам на основе закрытых свечей." : "Rule-based answers from closed candles."}</p>
    <div className="vi-actions">{prompts.map(prompt => <button key={prompt} className="vi-action" type="button"
      onClick={() => { setQuestion(prompt); useRules(prompt); }}>{prompt}</button>)}</div>
    <form className="vi-actions" onSubmit={event => { event.preventDefault(); useRules(question.trim()); }}>
      <label htmlFor={id}>{ru ? "Вопрос" : "Question"}</label>
      <input id={id} value={question} maxLength={ASSET_COPILOT_QUESTION_LIMIT} onChange={event => {
        setQuestion(event.target.value);
        if (active.current) {
          active.current.abort();
          active.current = null;
          setAi("idle");
        }
      }} />
      <button className="vi-action" type="submit" disabled={!question.trim()}>{ru ? "Спросить" : "Ask"}</button>
    </form>
    {aiEnabled && <div>
      <p>{ru ? "Режим AI передаёт OpenAI текст вопроса для выбора темы." : "AI mode sends the question text to OpenAI to identify its topic."}</p>
      <button type="button" className="vi-action" disabled={!fresh || !question.trim() || ai === "loading"}
        onClick={() => void askWithAi()}>{ai === "loading" ? (ru ? "Определяем тему…" : "Identifying topic…") :
          ru ? "Определить тему через AI" : "Identify topic with AI"}</button>
      {ai === "applied" && <p role="status">{ru ? "Тема определена AI. Ответ рассчитан по свечам." : "AI identified the topic. The answer is computed from candles."}</p>}
      {ai === "fallback" && <p role="status">{ru ? "AI недоступен. Показан ответ по правилам." : "AI is unavailable. Showing a rule-based answer."}</p>}
    </div>}
    {submitted !== null && <div aria-live="polite">
      {!answer ? <p>{ru ? "Обновите источник для ответа по текущему срезу." : "Refresh the source to answer from a current snapshot."}</p> :
        <div>
          {answer.intent === "delta" ? change ? <p>
            <b>{hours === 24 ? "24h" : "7d"}</b> · {formatVetoPrice(change.baseline.close)} → {formatVetoPrice(change.latest.close)}
            {" · "}{change.returnPct > 0 ? "+" : ""}{number.format(change.returnPct)}%</p> :
            <p>{ru ? "За выбранный период недостаточно закрытых свечей." : "The selected window lacks consecutive closed candles."}</p> :
            answer.intent === "help" ? <p>{ru ? "Попробуйте спросить о структуре, уровнях или изменениях." :
              "Ask about structure, levels or what changed."}</p> : <>
              <b>{answer.title}</b><ul>{answer.lines.map((line, index) => <li key={index}>{line}</li>)}</ul>
            </>}
          {answer.evidence.closedAt !== null && <small>{source} · {symbol} · 1H · {
            new Date(answer.evidence.closedAt + 1).toISOString().slice(0, 16).replace("T", " ")} UTC</small>}
        </div>}
    </div>}
    {submitted !== null && <a className="vi-action" href={chartLinkForMarketContext(symbol, "1h") ?? undefined}>
      {ru ? "Проверить на графике" : "Check on chart"}</a>}
  </section>;
}
