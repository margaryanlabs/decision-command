import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { SEC_COMPANIES, type AnnualStatement } from "@/domain/veto-invest-filings";
import type {SecIssuer} from "@/domain/veto-sec-issuer-directory";
import {ASSETS} from "@/domain/asset-catalog";
import { VetoInvestValuation } from "@/components/markets/veto-invest-valuation";
import { useI18n } from "@/lib/i18n";
import "@/components/markets/veto-invest-filings.css";

type Issuer = SecIssuer;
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
  const [query,setQuery] = useState("");
  const [matches,setMatches] = useState<SecIssuer[]>([]);
  const [searchState,setSearchState] = useState<"idle"|"searching"|"ready"|"error">("idle");
  useEffect(()=>{
    const cleaned=query.trim();
    if(cleaned.length<2){setMatches([]);setSearchState("idle");return;}
    const controller=new AbortController();
    setSearchState("searching");
    const timer=setTimeout(()=>{
      void fetch("/api/charts-sec-issuers?"+new URLSearchParams({q:cleaned}),{
        signal:controller.signal,headers:{Accept:"application/json"},
      }).then(async response=>{
        const data:unknown=await response.json();
        if(!response.ok||!data||typeof data!=="object"||!("ok" in data)||
           !data.ok||!("issuers" in data)||!Array.isArray(data.issuers))
          throw Error("SEC_DIRECTORY_UNAVAILABLE");
        if(!controller.signal.aborted){
          setMatches((data.issuers as unknown[]).filter((item):item is SecIssuer=>
            !!item&&typeof item==="object"&&
            typeof (item as SecIssuer).symbol==="string"&&
            typeof (item as SecIssuer).cik==="number"&&
            typeof (item as SecIssuer).name==="string"));
          setSearchState("ready");
        }
      }).catch(()=>{if(!controller.signal.aborted)setSearchState("error");});
    },250);
    return()=>{clearTimeout(timer);controller.abort();};
  },[query]);
  useEffect(() => {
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
  }, [symbol]);

  const result = state && state.symbol === symbol ? state.result : null;
  const issuer:Issuer | undefined = result?.ok ? result.issuer : SEC_COMPANIES.find(company=>company.symbol===symbol);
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
    <nav aria-label={title("Featured companies", "Избранные компании")}>
      {SEC_COMPANIES.map(company => <Link key={company.symbol} to="/invest" search={{ symbol: company.symbol }}
        aria-current={company.symbol === symbol ? "page" : undefined}>{company.symbol}</Link>)}
    </nav>
    <section className="veto-invest-filings__directory" aria-label={title("Find SEC issuer","Поиск компаний SEC")}>
      <label htmlFor="veto-sec-company-search">{title("Search all SEC-listed ticker identities","Поиск по официальному справочнику SEC")}</label>
      <input id="veto-sec-company-search" type="search" autoComplete="off"
        placeholder={title("Ticker or issuer name, e.g. TSLA, JPM…","Тикер или компания, например TSLA, JPM…")}
        value={query} onChange={event=>setQuery(event.target.value.slice(0,64))}/>
      {searchState==="searching"&&<small role="status">{title("Searching SEC directory…","Поиск в справочнике SEC…")}</small>}
      {searchState==="error"&&<small role="status">{title("SEC directory unavailable; featured company research remains accessible.",
        "Справочник SEC недоступен; анализ избранных компаний остаётся доступным.")}</small>}
      {searchState==="ready"&&!matches.length&&<small role="status">{title("No exact issuer matches in current SEC directory.",
        "Совпадений в текущем справочнике SEC нет.")}</small>}
      {matches.length>0&&<div className="veto-invest-filings__matches">
        {matches.map(company=><Link key={company.symbol+company.cik} to="/invest"
          search={{symbol:company.symbol}} aria-current={symbol===company.symbol?"page":undefined}>
          <strong>{company.symbol}</strong><span>{company.name}</span>
        </Link>)}
      </div>}
      <small>{title("A SEC ticker/CIK match is issuer identity, not a price quote or confirmation of available 10-K XBRL data.",
        "Тикер и CIK подтверждают эмитента, но не котировку или наличие полной отчётности 10-K XBRL.")}</small>
    </section>
    <div className="veto-invest-filings__issuer">
      <h2>{issuer?.name ?? symbol}</h2>
      {issuer && <div className="veto-invest-filings__crosslinks">
        {ASSETS[symbol]&&<Link to="/asset/$symbol" params={{symbol}}>
          {title("Open market profile","Профиль инструмента")}
        </Link>}
        {["AAPL","MSFT","NVDA","SPY","IWM","TLT","GLD"].includes(symbol)&&
          <Link to="/portfolio-scenarios" search={{symbol}}>
            {title("Portfolio scenario","Сценарий портфеля")}
          </Link>}
      </div>}
    </div>
    {!issuer && !result ? <p role="status">{title("Checking the issuer and its SEC filing identity…","Проверяем эмитента и его SEC идентификатор…")}</p> : null}
    {issuer && !result ? <p role="status">{title("Loading filings…", "Загружаем отчётность…")}</p> : null}
    {result && !result.ok ? <p role="status">{result.code==="INVEST_ISSUER_UNSUPPORTED"?
      title("Company not listed in the SEC ticker directory.","Компании нет в справочнике тикеров SEC."):
      result.code==="SEC_ACCESS_NOT_CONFIGURED"?
        title("SEC source contact is not configured on the server.","На сервере не настроен контакт SEC."):
        title("SEC financial statements are unavailable for this issuer.","Для этого эмитента отчётность SEC недоступна.")}</p> : null}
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
