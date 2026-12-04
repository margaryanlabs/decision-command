import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { capitalReturns } from "@/domain/veto-invest-capital-returns";
import { extendedFinancialRatios, financialStatementRatios, SEC_COMPANIES, type AnnualStatement, type TrailingStatement } from "@/domain/veto-invest-filings";
import type {SecIssuer} from "@/domain/veto-sec-issuer-directory";
import {ASSETS} from "@/domain/asset-catalog";
import { VetoInvestThesis } from "@/components/markets/veto-invest-thesis";
import { VetoInvestPeers } from "@/components/markets/veto-invest-peers";
import { VetoInvestValuation } from "@/components/markets/veto-invest-valuation";
import { VetoInvestFinancialHistory } from "@/components/markets/veto-invest-financial-history";
import { VetoMultiAssetResearch } from "@/components/markets/veto-multi-asset-research";
import { researchInstrument } from "@/domain/veto-global-instrument-registry";
import { isPortfolioScenarioSymbol } from "@/domain/veto-portfolio-what-if";
import { useI18n } from "@/lib/i18n";
import "@/components/markets/veto-invest-filings.css";

type Issuer = SecIssuer;
type Result = { ok: true; issuer: Issuer; sourceUrl: string; statements: AnnualStatement[];
  quarters: AnnualStatement[]; trailing: TrailingStatement | null }
  | { ok: false; code: string };
type View = "annual" | "quarterly" | "trailing";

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
  grossProfit: ["Gross profit", "Валовая прибыль"],
  equity: ["Stockholders’ equity", "Собственный капитал акционеров"],
  currentAssets: ["Current assets", "Оборотные активы"],
  currentLiabilities: ["Current liabilities", "Краткосрочные обязательства"],
  dividendsPaid: ["Common stock dividends paid", "Выплаченные дивиденды по обыкновенным акциям"],
  repurchases: ["Common stock repurchases", "Выкуп обыкновенных акций"],
  depreciationAmortization: ["Depreciation, depletion and amortization", "Амортизация и истощение ресурсов"],
  longTermDebtCurrent: ["Current portion of long-term debt", "Текущая часть долгосрочного долга"],
  longTermDebtNoncurrent: ["Noncurrent long-term debt", "Долгосрочный долг, нетекущая часть"],
} as const;

function Invest() {
  const { symbol } = Route.useSearch();
  const { locale } = useI18n();
  const ru = locale === "ru";
  const title = (en: string, translated: string) => ru ? translated : en;
  const [state, setState] = useState<{ symbol: string; attempt:number; result: Result } | null>(null);
  const [view, setView] = useState<View>("annual");
  const [attempt, setAttempt] = useState(0);
  const [selection, setSelection] = useState<{ symbol: string; view: View; end: string } | null>(null);
  const [query,setQuery] = useState("");
  const [directory,setDirectory] = useState<{query:string;status:"searching"|"ready"|"error";matches:SecIssuer[]}|null>(null);
  const cleanedQuery=query.trim();
  const currentDirectory=directory?.query===cleanedQuery?directory:null;
  const searchState=cleanedQuery.length<2?"idle":currentDirectory?.status??"searching";
  const matches=searchState==="ready"?currentDirectory?.matches??[]:[];
  useEffect(()=>{
    const cleaned=cleanedQuery;
    if(cleaned.length<2){setDirectory(null);return;}
    const controller=new AbortController();
    setDirectory({query:cleaned,status:"searching",matches:[]});
    const timeout=setTimeout(()=>{
      controller.abort();
      setDirectory({query:cleaned,status:"error",matches:[]});
    },12000);
    const timer=setTimeout(()=>{
      void fetch("/api/charts-sec-issuers?"+new URLSearchParams({q:cleaned}),{
        signal:controller.signal,headers:{Accept:"application/json"},
      }).then(async response=>{
        const data:unknown=await response.json();
        if(!response.ok||!data||typeof data!=="object"||!("ok" in data)||
           !data.ok||!("issuers" in data)||!Array.isArray(data.issuers))
          throw Error("SEC_DIRECTORY_UNAVAILABLE");
        if(!controller.signal.aborted){
          const matches=(data.issuers as unknown[]).filter((item):item is SecIssuer=>
            !!item&&typeof item==="object"&&
            typeof (item as SecIssuer).symbol==="string"&&
            typeof (item as SecIssuer).cik==="number"&&
            typeof (item as SecIssuer).name==="string");
          setDirectory({query:cleaned,status:"ready",matches});
        }
      }).catch(()=>{if(!controller.signal.aborted)setDirectory({query:cleaned,status:"error",matches:[]});}).finally(()=>clearTimeout(timeout));
    },250);
    return()=>{clearTimeout(timer);clearTimeout(timeout);controller.abort();};
  },[cleanedQuery]);
  useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(()=>{controller.abort();setState({symbol,attempt,result:{ok:false,code:"SEC_SOURCE_UNAVAILABLE"}});},20000);
    const query = new URLSearchParams({ symbol });
    void fetch("/api/charts-invest-filings?" + query, { signal: controller.signal })
      .then(async response => {
        const payload:unknown=await response.json();
        if(!payload||typeof payload!=="object"||!("ok" in payload))throw Error("SEC_SOURCE_UNAVAILABLE");
        if(payload.ok===false&&"code" in payload&&typeof payload.code==="string"&&((response.status===404&&payload.code==="INVEST_ISSUER_UNSUPPORTED")||(response.status===503&&["SEC_SOURCE_BUSY","SEC_ACCESS_NOT_CONFIGURED","SEC_DIRECTORY_UNAVAILABLE","SEC_SOURCE_UNAVAILABLE"].includes(payload.code))))return {ok:false,code:payload.code} as Result;
        if(!response.ok||payload.ok!==true)throw Error("SEC_SOURCE_UNAVAILABLE");
        return payload as Result;
      })
      .then(result => {
        if(!result||typeof result!=="object"||typeof result.ok!=="boolean"||(result.ok&&(result.issuer?.symbol!==symbol||!Array.isArray(result.statements)||!Array.isArray(result.quarters))))throw Error("SEC_SOURCE_UNAVAILABLE");
        if (!controller.signal.aborted) setState({ symbol, attempt, result });
      })
      .catch(() => {
        if (!controller.signal.aborted) setState({ symbol, attempt, result: { ok: false, code: "SEC_SOURCE_UNAVAILABLE" } });
      }).finally(()=>clearTimeout(timeout));
    return () => {clearTimeout(timeout);controller.abort();};
  }, [symbol, attempt]);

  const result = state && state.symbol === symbol && state.attempt===attempt ? state.result : null;
  const marketAsset=ASSETS[symbol];
  const listing=marketAsset?researchInstrument(marketAsset):null;
  const issuer:Issuer | undefined = result?.ok ? result.issuer : SEC_COMPANIES.find(company=>company.symbol===symbol);
  const trailing = result?.ok && view === "trailing" ? result.trailing : null;
  const periods = result?.ok && view !== "trailing" ? view === "annual" ? result.statements : result.quarters : [];
  const statement = trailing ?? periods.find(period => selection && selection.symbol === symbol && selection.view === view &&
    period.end === selection.end) ?? periods[0];
  const ratios = statement ? financialStatementRatios(statement) : null;
  const extended = statement ? extendedFinancialRatios(statement) : null;
  const capital = statement ? capitalReturns(statement) : null;
  const multiple = new Intl.NumberFormat(locale, {maximumFractionDigits:2});
  const percent = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 2 });
  const money = new Intl.NumberFormat(locale, { style: "currency", currency: "USD", maximumFractionDigits: 2 });
  const compact = new Intl.NumberFormat(locale, { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 2 });
  const valueLabel = (value: number | null | undefined, perShare = false) =>
    value == null || !Number.isFinite(value) ? "—" : perShare ? money.format(value) : compact.format(value);

  return <main className="veto-invest-filings">
    <header>
      <div className="veto-invest-filings__crosslinks">
        <Link to="/markets">{title("Markets", "Рынки")}</Link>
        <Link to="/ipo">{title("IPO filings", "Регистрации IPO")}</Link>
      </div>
      <h1>{title("VETO Invest · Company research", "VETO Invest · Анализ компаний")}</h1>
      <p>{title("Annual, quarterly and trailing financials from SEC EDGAR",
        "Годовые, квартальные и скользящие финансовые данные из SEC EDGAR")}</p>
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
      {searchState==="searching"&&<small role="status" data-veto-feedback="pending">{title("Searching SEC directory…","Поиск в справочнике SEC…")}</small>}
      {searchState==="error"&&<small role="status" data-veto-feedback="unavailable">{title("SEC directory unavailable; featured company research remains accessible.",
        "Справочник SEC недоступен; анализ избранных компаний остаётся доступным.")}</small>}
      {searchState==="ready"&&!matches.length&&<small role="status" data-veto-feedback="empty">{title("No exact issuer matches in current SEC directory.",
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
        {isPortfolioScenarioSymbol(symbol)&&
          <Link to="/portfolio-scenarios" search={{symbol}}>
            {title("Portfolio scenario","Сценарий портфеля")}
          </Link>}
      </div>}
    </div>
    {!issuer && !result ? <p role="status" data-veto-feedback="pending">{title("Checking the issuer and its SEC filing identity…","Проверяем эмитента и его SEC идентификатор…")}</p> : null}
    {issuer && !result ? <p role="status" data-veto-feedback="pending">{title("Loading filings…", "Загружаем отчётность…")}</p> : null}
    {result && !result.ok ? <div className="veto-invest-filings__retry">
      <p role="status" data-veto-feedback={result.code==="INVEST_ISSUER_UNSUPPORTED"?"empty":"unavailable"}>{result.code === "INVEST_ISSUER_UNSUPPORTED"
        ? title("Company not listed in the SEC ticker directory.", "Компании нет в справочнике тикеров SEC.")
        : result.code === "SEC_SOURCE_BUSY"
          ? title("Several filings are loading. Try again shortly.", "Сейчас загружаются другие отчёты. Повторите через несколько секунд.")
          : result.code === "SEC_ACCESS_NOT_CONFIGURED"
            ? title("SEC data access is not configured on this service.", "Доступ к данным SEC не настроен на этом сервисе.")
            : result.code === "SEC_DIRECTORY_UNAVAILABLE"
              ? title("SEC issuer directory is temporarily unavailable.", "Справочник эмитентов SEC временно недоступен.")
              : title("SEC financial statements are unavailable for this issuer.", "Для этого эмитента отчётность SEC недоступна.")}</p>
      {result.code !== "INVEST_ISSUER_UNSUPPORTED" && <button type="button" onClick={() => {
        setState(null);
        setAttempt(value => value + 1);
      }}>{title("Retry", "Повторить")}</button>}
    </div> : null}
    {result?.ok && <div className="veto-invest-filings__period">
      <label>{title("Statement period", "Вид отчётности")}
        <select value={view} onChange={event => setView(event.target.value as View)}>
          <option value="annual">{title("Annual", "Годовая")}</option>
          <option value="quarterly">{title("Reported quarter", "Отчётный квартал")}</option>
          <option value="trailing">{title("Trailing twelve months", "Последние 12 месяцев")}</option>
        </select>
      </label>
    </div>}
    {result?.ok && !statement && <p role="status" data-veto-feedback="empty">
      {view === "trailing"
        ? title("Trailing results require a fiscal-year report and comparable interim periods.",
          "Для расчёта за 12 месяцев нужен годовой отчёт и сопоставимые промежуточные периоды.")
        : title("SEC EDGAR has no matching reported periods for this view.", "В SEC EDGAR нет подходящих отчётных периодов.")}
    </p>}
    {statement ? <>
      <div className="veto-invest-period-receipt" data-invest-period-receipt aria-label={title("Selected filing scope","Контекст выбранной отчётности")}>
        <div><small>{title("Issuer","Эмитент")}</small><strong>{issuer?.symbol??symbol} · CIK {issuer?.cik??"—"}</strong></div>
        <div><small>{title("Period end","Конец периода")}</small><strong>{statement.end} · {view==="annual"?title("Annual","Год"):view==="quarterly"?title("Quarter","Квартал"):"TTM"}</strong></div>
        <div><small>{title("Filed on","Дата подачи")}</small><strong>{statement.filed}</strong></div>
        <a href={statement.filingUrl} target="_blank" rel="noopener noreferrer">{title("Inspect SEC filing","Открыть отчёт SEC")} ↗</a>
      </div>
      <p className="veto-invest-filings__method">{title("A filing date is not a live quote. Earlier fiscal periods may be restated in later filings; this view is not a point-in-time backtest.","Дата подачи отчёта — не время рыночной котировки. Более ранние периоды могут уточняться в следующих отчётах; этот экран не является историческим тестом на данных, известных в тот момент.")}</p>
      <div className="veto-invest-filings__period">
        {view !== "trailing" && <label>{title("Fiscal period end", "Конец финансового периода")}
          <select value={statement.end} onChange={event => setSelection({ symbol, view, end: event.target.value })}>
            {periods.map(period => <option value={period.end} key={period.end}>{period.end}</option>)}
          </select>
        </label>}
        <div>
          <p>{title("Fiscal period", "Финансовый период")} {statement.start}–{statement.end}</p>
          <a href={statement.filingUrl} target="_blank" rel="noreferrer">
            {trailing?.method === "annual-plus-comparative-ytd"
              ? title("Interim SEC filing dated", "Промежуточный отчёт SEC от")
              : title("SEC filing dated", "Отчёт SEC от")} {statement.filed}
          </a>
          {trailing?.method === "annual-plus-comparative-ytd" && <p>
            <a href={trailing.annual.filingUrl} target="_blank" rel="noreferrer">
              {title("Annual SEC filing dated", "Годовой отчёт SEC от")} {trailing.annual.filed}
            </a>
          </p>}
        </div>
      </div>
      <div className="veto-invest-filings__statements">
        {[
          { title: title("Income statement", "Отчёт о прибылях и убытках"), metrics: ["revenue", "grossProfit", "operatingIncome", "netIncome", "dilutedEps"] as const },
          { title: title("Balance sheet", "Баланс"), metrics: ["assets", "liabilities", "cash", "equity", "currentAssets", "currentLiabilities", "longTermDebtCurrent", "longTermDebtNoncurrent"] as const },
          { title: title("Cash flow statement", "Отчёт о движении денежных средств"), metrics: ["operatingCashFlow", "capex", "depreciationAmortization", "dividendsPaid", "repurchases"] as const },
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
      {ratios && <section className="veto-invest-filings__ratios" aria-labelledby="veto-invest-ratios-heading">
        <h3 id="veto-invest-ratios-heading">{title("Operating and balance-sheet ratios", "Рентабельность и баланс")}</h3>
        <dl>{([
          [title("Revenue growth · YoY", "Рост выручки · год к году"), statement.comparableRevenue?.change ?? null, statement.comparableRevenue?.end],
          [title("Operating margin", "Операционная маржа"), ratios.operatingMargin],
          [title("Net margin", "Чистая маржа"), ratios.netMargin],
          [title("Free cash flow margin", "Маржа свободного денежного потока"), ratios.freeCashFlowMargin],
          [title("Cash / assets", "Денежные средства / активы"), ratios.cashToAssets],
          [title("Liabilities / assets", "Обязательства / активы"), ratios.liabilitiesToAssets],
        ] as const).map(([label, value, comparativeEnd]) => <div key={label}>
          <dt>{label}</dt>
          <dd>{value === null ? "—" : percent.format(value)}</dd>
          {comparativeEnd && <small>{title("Compared with period ending", "К периоду на")} {comparativeEnd}</small>}
        </div>)}</dl>
        <p>{title("Revenue growth uses the prior-year comparison in the same SEC filing. Missing or conflicting facts remain blank.",
          "Рост выручки рассчитан по сопоставимому периоду из того же отчёта SEC. При отсутствии или расхождении данных значение не выводится.")}</p>
      </section>}
      {extended && <section className="veto-invest-filings__ratios" aria-labelledby="veto-invest-capital-quality">
        <h3 id="veto-invest-capital-quality">{title("Capital and liquidity quality", "Структура капитала и ликвидность")}</h3>
        <dl>
          <div><dt>{title("Gross margin", "Валовая маржа")}</dt><dd>{extended.grossMargin===null?"—":percent.format(extended.grossMargin)}</dd></div>
          <div><dt>{title("Current ratio", "Коэффициент текущей ликвидности")}</dt><dd>{extended.currentRatio===null?"—":multiple.format(extended.currentRatio)+"×"}</dd></div>
          <div><dt>{title("Equity / assets", "Собственный капитал / активы")}</dt><dd>{extended.equityToAssets===null?"—":percent.format(extended.equityToAssets)}</dd></div>
        </dl>
        <p>{title("Reported common-stock cash distributions are not dividend yield. Ratios use matched filing facts; missing data remain blank.",
          "Выплаты по обыкновенным акциям не являются дивидендной доходностью. Коэффициенты используют сопоставимые данные отчётности; пропуски не заменяются нулём.")}</p>
      </section>}
      {capital && <section className="veto-invest-filings__ratios" aria-labelledby="veto-invest-capital-returns">
        <h3 id="veto-invest-capital-returns">{title("Returns and debt", "Рентабельность и долговая нагрузка")}</h3>
        <dl>
          <div><dt>{title("ROA · reported period", "ROA · за отчётный период")}</dt><dd>{capital.roa===null?"—":percent.format(capital.roa)}</dd></div>
          <div><dt>{title("ROE · reported period", "ROE · за отчётный период")}</dt><dd>{capital.roe===null?"—":percent.format(capital.roe)}</dd></div>
          <div><dt>{title("Reported long-term debt", "Долгосрочный долг, включая текущую часть")}</dt><dd>{valueLabel(capital.longTermDebt)}</dd></div>
          <div><dt>{title("Long-term debt / equity", "Долгосрочный долг / капитал")}</dt><dd>{capital.longTermDebtToEquity===null?"—":multiple.format(capital.longTermDebtToEquity)+"×"}</dd></div>
          <div><dt>{title("Operating EBITDA proxy", "Приближённая операционная EBITDA")}</dt><dd>{valueLabel(capital.operatingEbitdaProxy)}</dd></div>
          <div><dt>{title("Long-term debt / operating EBITDA proxy (annual)", "Долгосрочный долг / приближённая EBITDA (год)")}</dt><dd>{capital.longTermDebtToOperatingEbitda===null?"—":multiple.format(capital.longTermDebtToOperatingEbitda)+"×"}</dd></div>
        </dl>
        <p>{title("ROA and ROE use reported net income divided by average opening and closing assets or equity; quarterly returns are not annualized. Debt excludes unverified short-term borrowing and leases. EBITDA proxy = operating income plus reported depreciation, depletion and amortization, not issuer-reported EBITDA.",
          "ROA и ROE используют отчётную чистую прибыль и среднее значение активов или капитала на начало и конец периода; квартальные коэффициенты не пересчитываются на год. Долг не включает неподтверждённые краткосрочные займы и аренду. Приближённая EBITDA = операционная прибыль плюс отчётная амортизация и истощение ресурсов, а не EBITDA, опубликованная эмитентом.")}</p>
      </section>}
      <p className="veto-invest-filings__method">
        {title("USD. Free cash flow equals operating cash flow less capital expenditure.",
          "USD. Свободный денежный поток равен операционному потоку за вычетом капитальных затрат.")}{" "}
        {trailing?.method === "annual-plus-comparative-ytd"
          ? title("Trailing flows use the full fiscal year plus the current fiscal year to date, minus the comparable prior-year period in the same interim filing. Balance-sheet items are as of the period end.",
            "Потоки за 12 месяцев равны итогам полного финансового года плюс текущий период с начала года минус сопоставимый период прошлого года из того же квартального отчёта. Баланс приведён на конец периода.")
          : view === "quarterly"
            ? title("Quarter figures use the selected 10-Q filing. Cells remain blank when a metric is reported only year to date.",
              "Данные за квартал взяты из выбранной формы 10-Q. Ячейки остаются пустыми, если показатель доступен только с начала года.")
            : title("Earlier periods can reflect comparative figures from a later filing. The filing link identifies the report used for the selected period.",
              "Прошлые периоды могут содержать сравнительные данные из более позднего отчёта. Ссылка указывает на источник выбранного периода.")}
      </p>
    </> : null}
    {result?.ok && <VetoInvestFinancialHistory key={symbol} statements={result.statements}/>}
    {marketAsset && listing && (listing.kind==="equity"||listing.kind==="depositary_receipt") && <VetoMultiAssetResearch key={symbol} asset={marketAsset} ru={ru}/>}
    {result?.ok ? <VetoInvestPeers key={symbol} base={result}/> : null}
    {result?.ok && statement && view !== "trailing" ? <VetoInvestThesis key={symbol} evidence={{symbol:result.issuer.symbol,cik:result.issuer.cik,periodEnd:statement.end,filed:statement.filed,filingUrl:statement.filingUrl}}/> : null}
    {issuer ? <VetoInvestValuation key={symbol} /> : null}
  </main>;
}
