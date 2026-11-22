import { useId, useMemo, useState } from "react";
import type { Candle } from "@/data/market/market-intelligence";
import { analyzeAutoChart } from "@/domain/auto-chart-analysis";
import { answerChartQuestion } from "@/domain/veto-charts-assistant";
import { analyzeChartStructure } from "@/domain/veto-charts-structure";
import { compareChartMarket } from "@/domain/chart-market-comparison";
import { chartLinkForMarketContext } from "@/domain/veto-charts-v74-market-links";
import { formatVetoPrice } from "@/domain/veto-price-format";

export function VetoAssetEvidenceAssistant({ rows, asOf, symbol, source, hours, fresh, ru }: {
  rows: Candle[]; asOf: number; symbol: string; source: string; hours: 24 | 168; fresh: boolean; ru: boolean;
}) {
  const id = useId();
  const [question, setQuestion] = useState("");
  const [submitted, setSubmitted] = useState("");
  const result = useMemo(() => analyzeAutoChart(rows, "1h", asOf), [rows, asOf]);
  const structure = useMemo(() => analyzeChartStructure(result), [result]);
  const prompts = ru ? ["Что изменилось?", "Где поддержка?", "Какая структура?"] : ["What changed?", "Where is support?", "What is the structure?"];
  const answer = submitted && fresh ? answerChartQuestion(submitted, result, symbol, "1h", ru, structure) : null;
  const change = answer?.intent === "delta" ? compareChartMarket(rows, asOf, hours) : null;
  const number = new Intl.NumberFormat(ru ? "ru-RU" : "en-GB", { maximumFractionDigits: 2 });
  return <section className="ve-asset-assistant" data-asset-copilot aria-label={ru ? "Помощник по данным" : "Evidence assistant"}>
    <h4>{ru ? "Спросите о рынке" : "Ask about this market"}</h4>
    <p>{ru ? "Ответы по правилам на основе закрытых свечей." : "Rule-based answers from closed candles."}</p>
    <div className="vi-actions">{prompts.map(prompt => <button key={prompt} className="vi-action" type="button"
      onClick={() => { setQuestion(prompt); setSubmitted(prompt); }}>{prompt}</button>)}</div>
    <form className="vi-actions" onSubmit={event => { event.preventDefault(); setSubmitted(question.trim()); }}>
      <label htmlFor={id}>{ru ? "Вопрос" : "Question"}</label>
      <input id={id} value={question} maxLength={240} onChange={event => setQuestion(event.target.value)} />
      <button className="vi-action" type="submit" disabled={!question.trim()}>{ru ? "Спросить" : "Ask"}</button>
    </form>
    {submitted && <div aria-live="polite">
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
    {submitted && <a className="vi-action" href={chartLinkForMarketContext(symbol, "1h") ?? undefined}>
      {ru ? "Проверить на графике" : "Check on chart"}</a>}
  </section>;
}
