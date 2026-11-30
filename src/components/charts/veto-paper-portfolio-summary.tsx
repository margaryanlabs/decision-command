import { useMemo } from "react";
import { synchronizedPaperPortfolio, observedPaperWindow } from "@/domain/chart-paper-portfolio";
import {paperCapitalAllocation} from "@/domain/veto-pcc-capital-allocation";
import type { PaperDockRun } from "@/domain/veto-charts-v129-paper-dock";

const STRATEGIES: Record<string, string> = {
  VETO_GUARDED: "Guarded Fusion", MOMENTUM: "Momentum 5/20",
  MEAN_REVERSION: "Mean Reversion", BREAKOUT: "Range Breakout",
};

export function VetoPaperPortfolioSummary({ runs, asOf, ru }: {
  runs: readonly PaperDockRun[]; asOf: number; ru: boolean;
}) {
  const portfolio = useMemo(() => synchronizedPaperPortfolio(runs, asOf), [runs, asOf]);
  const window = portfolio ? observedPaperWindow(portfolio.history) : null;
  const allocation=portfolio?paperCapitalAllocation(runs,portfolio.last.slot,asOf,portfolio.last.equity):null;
  const locale = ru ? "ru-RU" : "en-US";
  const currency = new Intl.NumberFormat(locale, { style: "currency", currency: "USD" });
  const utc = (ms: number) => new Intl.DateTimeFormat(locale, {
    dateStyle: "medium", timeStyle: "short", timeZone: "UTC",
  }).format(ms) + " UTC";
  return <section className="vi-panel" data-synchronized-paper-portfolio aria-label={ru ? "Сводный портфель Paper" : "Combined Paper portfolio"}>
    <h3>{ru ? "Сводный капитал Paper" : "Combined Paper equity"}</h3>
    {!portfolio ? <p role="status">{ru ? "В журнале пока нет общей минуты оценки для всех запусков." :
      "Ledger marks do not yet share an observed minute across all runs."}</p> : <>
      <div className="ve-equity-reading">
        <strong>{currency.format(portfolio.last.equity)}</strong>
        <time dateTime={new Date(portfolio.last.observedAt).toISOString()}>{utc(portfolio.last.observedAt)}</time>
      </div>
      <p>{portfolio.runs} {ru ? "запусков Paper" : "Paper runs"} · {portfolio.history.length} {
        ru ? "совпавших минут" : "matched minutes"}</p>
      {allocation&&<div data-pcc-paper-allocation><h4>{ru?"Распределение капитала по инструментам запусков":"Equity by configured run instrument"}</h4><p>{ru?"Включает виртуальные деньги внутри каждого запуска; не рыночная экспозиция.":"Includes virtual cash in each run; not market exposure."}</p><dl className="pcc-capital-allocation">{allocation.rows.map(row=><div key={row.symbol}><dt>{row.symbol} · {row.runs} · {row.weight===null?"—":row.weight.toFixed(1)+"%"}</dt><dd>{currency.format(row.equity)}</dd></div>)}</dl></div>}
      {portfolio.history.length > 1 && <>
        <EquityPath history={portfolio.history} ru={ru} />
        {window && <div className="pcc-brief-metrics" data-pcc-paper-window>
          <div><small>{ru?"Изменение оценок":"Change in marks"}</small><strong>{currency.format(window.change)}</strong><small>{window.changePct===null?"—":window.changePct.toFixed(2)+"%"}</small></div>
          <div><small>{ru?"Макс. наблюдаемая просадка":"Max observed drawdown"}</small><strong>{window.maxDrawdown.toFixed(2)}%</strong></div>
        </div>}
        <p>{ru?"Только совпавшие минуты доступного окна. Пропуски могут скрывать более глубокую просадку. Это не полная история и не доходность сделок.":"Matched minutes in the available window only. Gaps can hide deeper drawdowns. Not lifetime history or trade returns."}</p>
        <p>{utc(portfolio.first.slot)} → {utc(portfolio.last.slot)} · {portfolio.missing} {
          ru ? "минут без общей оценки" : "unmatched minutes"}</p>
        <h4>{ru ? "Вклад стратегий за этот период" : "Strategy contribution in this window"}</h4>
        <dl>{portfolio.contributions.map(row => <div className="ve-equity-reading" key={row.strategy}>
          <dt>{STRATEGIES[row.strategy] ?? row.strategy} · {row.runs}</dt>
          <dd>{row.change > 0 ? "+" : ""}{currency.format(row.change)}</dd>
        </div>)}</dl>
      </>}
      <small>{ru ? "Виртуальный капитал. Суммируются оценки из одной минуты. Пробелы сохраняются." :
        "Virtual equity. Marks are summed within matching minutes. Gaps are preserved."}</small>
    </>}
  </section>;
}

function EquityPath({ history, ru }: {
  history: NonNullable<ReturnType<typeof synchronizedPaperPortfolio>>["history"]; ru: boolean;
}) {
  const startAt = history[0]!.slot, stopAt = history.at(-1)!.slot;
  const values = history.map(row => row.equity);
  const low = Math.min(...values), high = Math.max(...values);
  const pad = Math.max(0.01, (high - low) * .15);
  const x = (t: number) => 12 + 456 * (t - startAt) / (stopAt - startAt);
  const y = (v: number) => 112 - 100 * (v - low + pad) / (high - low + pad * 2);
  return <svg viewBox="0 0 480 126" className="v75-equity-svg" role="img"
    aria-label={ru ? "Динамика синхронных оценок Paper" : "Matched Paper equity timeline"}>
    {[25, 65, 105].map(p => <line key={p} x1="10" x2="470" y1={p} y2={p} stroke="currentColor" opacity=".16" />)}
    <path d={history.map((row, i) => (row.slot - (history[i - 1]?.slot ?? -1) === 60_000 ? "L" : "M") +
      x(row.slot) + " " + y(row.equity)).join(" ")} fill="none" stroke="currentColor" strokeWidth="1.5" />
    {history.map(row => <circle key={row.slot} cx={x(row.slot)} cy={y(row.equity)} r="2" fill="currentColor" />)}
  </svg>;
}
