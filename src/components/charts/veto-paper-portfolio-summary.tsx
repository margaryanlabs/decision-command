import { useMemo } from "react";
import { synchronizedPaperPortfolio, observedPaperWindow } from "@/domain/chart-paper-portfolio";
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
  const contributionMagnitude = portfolio?.contributions.reduce((max, row) => Math.max(max, Math.abs(row.change)), 0) ?? 0;
  const locale = ru ? "ru-RU" : "en-US";
  const currency = new Intl.NumberFormat(locale, { style: "currency", currency: "USD" });
  const utc = (ms: number) => new Intl.DateTimeFormat(locale, {
    dateStyle: "medium", timeStyle: "short", timeZone: "UTC",
  }).format(ms) + " UTC";
  return <section className="vi-panel" data-synchronized-paper-portfolio aria-label={ru ? "Сводный портфель Paper" : "Combined Paper portfolio"}>
    <h3>{ru ? "Сводный капитал Paper" : "Combined Paper equity"}</h3>
    {!portfolio ? <div className="pcc-equity-empty" role="status"><strong>{ru?"Нет сопоставимой оценки":"No matched valuation"}</strong><p>{ru ? "В журнале пока нет общей минуты оценки для всех запусков." :
      "Ledger marks do not yet share an observed minute across all runs."}</p></div> : <>
      <div className="ve-equity-reading">
        <strong>{currency.format(portfolio.last.equity)}</strong>
        <time dateTime={new Date(portfolio.last.observedAt).toISOString()}>{utc(portfolio.last.observedAt)}</time>
      </div>
      <p>{portfolio.runs} {ru ? "запусков Paper" : "Paper runs"} · {portfolio.history.length} {
        ru ? "совпавших минут" : "matched minutes"}</p>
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
        <dl className="pcc-contribution-list">{portfolio.contributions.map(row => {
          const width=contributionMagnitude>0?Math.min(100,Math.abs(row.change)/contributionMagnitude*100):0;
          const direction=row.change>0?"positive":row.change<0?"negative":"flat";
          return <div className="pcc-contribution-row" key={row.strategy} data-direction={direction}>
            <dt>{STRATEGIES[row.strategy] ?? row.strategy} · {row.runs}</dt>
            <dd><strong>{row.change > 0 ? "+" : ""}{currency.format(row.change)}</strong><span className="pcc-contribution-track" aria-hidden="true"><span style={{width:width+"%"}}/></span></dd>
          </div>;
        })}</dl>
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
  const axisFormat=new Intl.NumberFormat(ru?"ru-RU":"en-US",{style:"currency",currency:"USD",notation:"compact",maximumFractionDigits:2});
  const axisTime=new Intl.DateTimeFormat(ru?"ru-RU":"en-GB",{month:"short",day:"numeric",hour:"2-digit",minute:"2-digit",timeZone:"UTC"});
  const ticks=[high+pad,low+(high-low)/2,low-pad];
  return <figure className="pcc-equity-figure">
    <figcaption><span>{ru?"Синхронные оценки Paper":"Matched Paper marks"}</span><small>USD · UTC</small></figcaption>
    <svg viewBox="0 0 480 126" className="v75-equity-svg" role="img"
      aria-label={ru ? "Динамика синхронных оценок Paper" : "Matched Paper equity timeline"}>
      {ticks.map((value,i)=><line key={i} x1="12" x2="468" y1={y(value)} y2={y(value)} stroke="currentColor" opacity=".16"/>)}
      <path d={history.map((row, i) => (row.slot - (history[i - 1]?.slot ?? -1) === 60_000 ? "L" : "M") +
        x(row.slot) + " " + y(row.equity)).join(" ")} fill="none" stroke="currentColor" strokeWidth="1.5" vectorEffect="non-scaling-stroke"/>
      {history.map(row => <circle key={row.slot} cx={x(row.slot)} cy={y(row.equity)} r="2" fill="currentColor"/>)}
    </svg>
    <div className="pcc-equity-scale" aria-label={ru?"Диапазон наблюдаемых оценок":"Observed valuation range"}>
      <span>{ru?"Мин.":"Low"} <strong>{axisFormat.format(low)}</strong></span>
      <span>{ru?"Макс.":"High"} <strong>{axisFormat.format(high)}</strong></span>
    </div>
    <div className="pcc-equity-time">
      <time dateTime={new Date(startAt).toISOString()}>{axisTime.format(startAt)}</time>
      <time dateTime={new Date(stopAt).toISOString()}>{axisTime.format(stopAt)}</time>
    </div>
  </figure>;
}
