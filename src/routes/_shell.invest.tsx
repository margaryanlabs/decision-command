import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { SEC_COMPANIES, type AnnualStatement } from "@/domain/veto-invest-filings";
import { VetoInvestValuation } from "@/components/markets/veto-invest-valuation";
import { useI18n } from "@/lib/i18n";
import "@/components/markets/veto-invest-filings.css";

type Issuer = (typeof SEC_COMPANIES)[number];
type Result = { ok: true; issuer: Issuer; sourceUrl: string; statements: AnnualStatement[] }
  | { ok: false; code: string };

export const Route = createFileRoute("/_shell/invest")({
  validateSearch: (params: Record<string, unknown>) => ({
    symbol: typeof params["symbol"] === "string" ? params["symbol"].slice(0, 16).toUpperCase() : SEC_COMPANIES[0].symbol,
  }),
  head: () => ({ meta: [{ title: "VETO Invest — SEC Financial Statements" }] }),
  component: Invest,
});

const labels = {
  revenue: ["Revenue", "Выручка"],
  operatingIncome: ["Operating income", "Операционная прибыль"],
  netIncome: ["Net income", "Чистая прибыль"],
  dilutedEps: ["Diluted EPS", "Разводнённая прибыль на акцию"],
  assets: ["Total assets", "Активы"],
  liabilities: ["Total liabilities", "Обязательства"],
  cash: ["Cash and cash equivalents", "Денежные средства и их эквиваленты"],
  operatingCashFlow: ["Operating cash flow", "Операционный денежный поток"],
  capex: ["Capital expenditure", "Капитальные затраты"],
} as const;

function Invest() {
  const { symbol } = Route.useSearch();
  const { locale } = useI18n();
  const ru = locale === "ru";
  const title = (en: string, translated: string) => ru ? translated : en;
  const [state, setState] = useState<{ symbol: string; result: Result } | null>(null);
  const [selection, setSelection] = useState<{ symbol: string; end: string } | null>(null);
  const issuer = SEC_COMPANIES.find(company => company.symbol === symbol);
  useEffect(() => {
    if (!issuer) return;
    const controller = new AbortController();
    const query = new URLSearchParams({ symbol });
    void fetch("/api/charts-invest-filings?" + query, { signal: controller.signal })
      .then(response => response.json() as Promise<Result>)
      .then(result => {
        if (!controller.signal.aborted) setState({ symbol, result });
      })
      .catch(() => {
        if (!controller.signal.aborted) setState({ symbol, result: { ok: false, code: "SEC_SOURCE_UNAVAILABLE" } });
      });
    return () => controller.abort();
  }, [issuer, symbol]);

  const result = state && state.symbol === symbol ? state.result : null;
  const statement = result?.ok
    ? result.statements.find(period => selection && selection.symbol === symbol && period.end === selection.end) ?? result.statements[0]
    : undefined;
  const money = new Intl.NumberFormat(locale, { style: "currency", currency: "USD", maximumFractionDigits: 2 });
  const compact = new Intl.NumberFormat(locale, { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 2 });
  const valueLabel = (value: number | null, perShare = false) =>
    value === null ? "—" : perShare ? money.format(value) : compact.format(value);

  return <main className="veto-invest-filings">
    <header>
      <div className="veto-invest-filings__crosslinks">
        <Link to="/markets">{title("Markets", "Рынки")}</Link>
        <Link to="/ipo">{title("IPO filings", "Регистрации IPO")}</Link>
      </div>
      <h1>{title("Financial statements", "Финансовая отчётность")}</h1>
      <p>{title("Annual financials from SEC EDGAR", "Годовые финансовые данные из SEC EDGAR")}</p>
    </header>
    <nav aria-label={title("Companies", "Компании")}>
      {SEC_COMPANIES.map(company => <Link key={company.symbol} to="/invest" search={{ symbol: company.symbol }}
        aria-current={company.symbol === symbol ? "page" : undefined}>{company.symbol}</Link>)}
    </nav>
    <div className="veto-invest-filings__issuer">
      <h2>{issuer?.name ?? symbol}</h2>
      {issuer && <div className="veto-invest-filings__crosslinks">
        <Link to="/asset/$symbol" params={{ symbol }}>{title("Open market profile", "Профиль инструмента")}</Link>
        <Link to="/portfolio-scenarios" search={{ symbol }}>{title("Portfolio scenario", "Сценарий портфеля")}</Link>
      </div>}
    </div>
    {!issuer ? <p role="status">{title("Choose a company with verified SEC filing coverage.", "Выберите компанию с проверенным покрытием SEC.")}</p> : null}
    {issuer && !result ? <p role="status">{title("Loading filings…", "Загружаем отчётность…")}</p> : null}
    {result && !result.ok ? <p role="status">{title("SEC financial statements are unavailable.", "Финансовая отчётность SEC недоступна.")}</p> : null}
    {result?.ok && statement ? <>
      <div className="veto-invest-filings__period">
        <label>{title("Fiscal period end", "Конец финансового периода")}
          <select value={statement.end} onChange={event => setSelection({ symbol, end: event.target.value })}>
            {result.statements.map(period => <option value={period.end} key={period.end}>{period.end}</option>)}
          </select>
        </label>
        <div>
          <p>{title("Fiscal period", "Финансовый период")} {statement.start}–{statement.end}</p>
          <a href={statement.filingUrl} target="_blank" rel="noreferrer">
            {title("SEC filing dated", "Отчёт SEC от")} {statement.filed}
          </a>
        </div>
      </div>
      <div className="veto-invest-filings__statements">
        {[
          { title: title("Income statement", "Отчёт о прибылях и убытках"), metrics: ["revenue", "operatingIncome", "netIncome", "dilutedEps"] as const },
          { title: title("Balance sheet", "Баланс"), metrics: ["assets", "liabilities", "cash"] as const },
          { title: title("Cash flow statement", "Отчёт о движении денежных средств"), metrics: ["operatingCashFlow", "capex"] as const },
        ].map(group => <section key={group.title}>
          <h3>{group.title}</h3>
          <dl>{group.metrics.map(metric => <div key={metric}>
            <dt>{labels[metric][ru ? 1 : 0]}</dt><dd>{valueLabel(statement.values[metric], metric === "dilutedEps")}</dd>
          </div>)}
          {group.metrics[0] === "operatingCashFlow" ? <div>
            <dt>{title("Free cash flow", "Свободный денежный поток")}</dt>
            <dd>{valueLabel(statement.freeCashFlow)}</dd>
          </div> : null}</dl>
        </section>)}
      </div>
      <p className="veto-invest-filings__method">
        {title("USD. Free cash flow equals operating cash flow less capital expenditure. Earlier periods can reflect comparative figures from a later filing. The filing link identifies the accession used for every figure in the selected period.",
          "USD. Свободный денежный поток равен операционному потоку за вычетом капитальных затрат. Прошлые периоды могут содержать сравнительные данные из более позднего отчёта. Ссылка указывает на документ, из которого взяты все значения периода.")}
      </p>
    </> : null}
    {issuer ? <VetoInvestValuation key={symbol} /> : null}
  </main>;
}
