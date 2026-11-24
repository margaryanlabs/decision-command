import type {ReportedShares} from "@/domain/veto-invest-observed-inputs";
import {investAnnualTrend} from "@/domain/veto-invest-trend";
import {investCashQuality} from "@/domain/veto-invest-quality";
import {portfolioScenarioSupports} from "@/components/markets/veto-portfolio-scenario-editor";
import {CouncilWorkspaceLink} from "@/components/ai/veto-synapse";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { financialStatementRatios, SEC_COMPANIES, type AnnualStatement, type TrailingStatement } from "@/domain/veto-invest-filings";
import type {SecIssuer} from "@/domain/veto-sec-issuer-directory";
import {ASSETS} from "@/domain/asset-catalog";
import { VetoInvestThesis } from "@/components/markets/veto-invest-thesis";
import { VetoInvestPeers } from "@/components/markets/veto-invest-peers";
import { VetoInvestValuation } from "@/components/markets/veto-invest-valuation";
import { useI18n } from "@/lib/i18n";
import "@/components/markets/veto-invest-filings.css";

type Issuer = SecIssuer;
type Result = { ok: true; issuer: Issuer; sourceUrl: string; statements: AnnualStatement[];
  quarters: AnnualStatement[]; trailing: TrailingStatement | null; reportedShares?:ReportedShares|null }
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
} as const;

function Invest() {
  const { symbol } = Route.useSearch();
  const { locale } = useI18n();
  const ru = locale === "ru";
  const title = (en: string, translated: string) => ru ? translated : en;
  const [state, setState] = useState<{ symbol: string; result: Result } | null>(null);
  const [view, setView] = useState<View>("annual");
  const [attempt, setAttempt] = useState(0);
  const [selection, setSelection] = useState<{ symbol: string; view: View; end: string } | null>(null);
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
  }, [symbol, attempt]);

  const result = state && state.symbol === symbol ? state.result : null;
  const issuer:Issuer | undefined = result?.ok ? result.issuer : SEC_COMPANIES.find(company=>company.symbol===symbol);
  const trailing = result?.ok && view === "trailing" ? result.trailing : null;
  const periods = result?.ok && view !== "trailing" ? view === "annual" ? result.statements : result.quarters : [];
  const statement = trailing ?? periods.find(period => selection && selection.symbol === symbol && selection.view === view &&
    period.end === selection.end) ?? periods[0];
  const ratios = statement ? financialStatementRatios(statement) : null;
  const cashQuality=result?.ok?investCashQuality(result.statements,result.issuer.cik,new Date().toISOString().slice(0,10)):null;
  const trend=result?.ok?investAnnualTrend(result.statements,result.issuer.cik,new Date().toISOString().slice(0,10)):null;
  const percent = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 2 });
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
        <CouncilWorkspaceLink origin="invest" context={symbol} ru={locale==="ru"}/>
        {ASSETS[symbol]&&<Link to="/asset/$symbol" params={{symbol}}>
          {title("Open market profile","Профиль инструмента")}
        </Link>}
        {portfolioScenarioSupports(symbol)&&
          <Link to="/portfolio-scenarios" search={{symbol}}>
            {title("Portfolio scenario","Сценарий портфеля")}
          </Link>}
      </div>}
    </div>
    {!issuer && !result ? <p role="status">{title("Checking the issuer and its SEC filing identity…","Проверяем эмитента и его SEC идентификатор…")}</p> : null}
    {issuer && !result ? <p role="status">{title("Loading filings…", "Загружаем отчётность…")}</p> : null}
    {result && !result.ok ? <div className="veto-invest-filings__retry">
      <p role="status">{result.code === "INVEST_ISSUER_UNSUPPORTED"
        ? title("Company not listed in the SEC ticker directory.", "Компании нет в справочнике тикеров SEC.")
        : result.code === "SEC_SOURCE_BUSY"
          ? title("Several filings are loading. Try again shortly.", "Сейчас загружаются другие отчёты. Повторите через несколько секунд.")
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
    {result?.ok && !statement && <p role="status">
      {view === "trailing"
        ? title("Trailing results require a fiscal-year report and comparable interim periods.",
          "Для расчёта за 12 месяцев нужен годовой отчёт и сопоставимые промежуточные периоды.")
        : title("SEC EDGAR has no matching reported periods for this view.", "В SEC EDGAR нет подходящих отчётных периодов.")}
    </p>}
    {statement ? <>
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
    {result?.ok&&<section className="veto-invest-filings__ratios veto-invest-trend" aria-labelledby="veto-invest-trend-heading">
      <h3 id="veto-invest-trend-heading">{title("Fundamental growth · fiscal history","Фундаментальная динамика · финансовые годы")}</h3>
      <p>{title("Annualized growth across consecutive complete fiscal years. Reported values may reflect later restatements.","Среднегодовые темпы роста за последовательные полные финансовые годы. Значения могут учитывать последующий пересмотр отчётности.")}</p>
      {trend?<><dl>{([[title("Revenue CAGR","Среднегодовой рост выручки"),trend.revenueCagr],[title("Net income CAGR","Среднегодовой рост чистой прибыли"),trend.netIncomeCagr],[title("Free cash flow CAGR","Среднегодовой рост FCF"),trend.fcfCagr]] as const).map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value===null?"—":percent.format(value)}</dd></div>)}<div><dt>{title("Operating margin change (pp)","Изменение операционной маржи (п.п.)")}</dt><dd>{trend.operatingMarginChangePp===null?"—":trend.operatingMarginChangePp.toFixed(2)}</dd></div><div><dt>{title("Annual intervals","Годовых интервалов")}</dt><dd>{trend.years}</dd></div></dl>
      {trend.omittedPeriods>0&&<p>{title("Older nonconsecutive periods excluded:","Исключено более ранних периодов с разрывами:")} {trend.omittedPeriods}</p>}
      <div className="veto-invest-trend__history">{trend.points.map(point=><article key={point.end}><header><strong>{point.end}</strong><a href={point.filingUrl} target="_blank" rel="noreferrer">SEC · {point.filed}</a></header><dl>{([[title("Revenue","Выручка"),point.revenue],[title("Operating income","Операционная прибыль"),point.operatingIncome],[title("Net income","Чистая прибыль"),point.netIncome],[title("Free cash flow","Свободный денежный поток"),point.fcf]] as const).map(([label,value])=><div key={label}><dt>{label}</dt><dd>{valueLabel(value)}</dd></div>)}</dl></article>)}</div>
      <p>{title("Growth is withheld if a metric is missing or nonpositive in any included year. Margin change is expressed in percentage points. These figures are historical, not forecasts.","Рост не рассчитывается, если показатель отсутствует или неположителен хотя бы в одном включённом году. Изменение маржи — в процентных пунктах. Это исторические данные, а не прогноз.")}</p></>:<p role="status">{title("Comparable fiscal history unavailable.","Сопоставимая финансовая история недоступна.")}</p>}
    </section>}
    {result?.ok&&<section className="veto-invest-filings__ratios veto-invest-quality" aria-labelledby="veto-invest-quality-heading">
      <h3 id="veto-invest-quality-heading">{title("Cash quality · annual history","Качество прибыли · годовая история")}</h3>
      <p>{title("Compare reported profits and operating cash flows over up to five fiscal years. Missing data are not treated as zero.","Сравнение чистой прибыли и операционного денежного потока за период до пяти финансовых лет. Пропуски не заменяются нулями.")}</p>
      {cashQuality?.history.length?<><p>{title("Positive free cash flow periods","Периоды с положительным свободным денежным потоком")}: <strong>{cashQuality.positiveFcfPeriods} / {cashQuality.observedFcfPeriods}</strong> ({title("observed","с доступными данными")}; {cashQuality.history.length} {title("reported periods","отчётных периодов")}).</p>
      <div className="veto-invest-quality__history">{cashQuality.history.map(period=><article key={period.end}><header><h4>{period.end}</h4><a href={period.filingUrl} target="_blank" rel="noreferrer">SEC · {period.filed}</a></header><dl>
        {([[title("Net income","Чистая прибыль"),valueLabel(period.netIncome)],[title("Operating cash flow","Операционный поток"),valueLabel(period.operatingCashFlow)],[title("Free cash flow","Свободный поток"),valueLabel(period.freeCashFlow)],[title("Cash conversion (OCF / positive net income)","Конверсия прибыли в деньги (OCF / прибыль)"),period.cashConversion===null?"—":period.cashConversion.toFixed(2)+"×"],[title("Capex / revenue","Капзатраты / выручка"),period.capexIntensity===null?"—":percent.format(period.capexIntensity)],[title("(Net income − OCF) / closing assets","(Прибыль − OCF) / активы на конец периода"),period.accrualToClosingAssets===null?"—":percent.format(period.accrualToClosingAssets)]] as const).map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
      </dl></article>)}</div><p>{title("Historical accounting ratios, not a rating or cash-flow forecast. The accrual measure uses closing assets, not average assets; cash conversion is omitted for nonpositive net income. Earlier figures may be restated in later filings.","Исторические бухгалтерские показатели, а не рейтинг или прогноз. Показатель начислений использует активы на конец периода, а не средние активы; конверсия не рассчитывается при неположительной прибыли. Прежние значения могут быть пересмотрены в последующих отчётах.")}</p></>:<p role="status">{title("Verified annual history unavailable.","Подтверждённая годовая история недоступна.")}</p>}
    </section>}
    {result?.ok ? <VetoInvestPeers key={symbol} base={result}/> : null}
    {result?.ok && statement && view !== "trailing" ? <VetoInvestThesis key={symbol} evidence={{symbol:result.issuer.symbol,cik:result.issuer.cik,periodEnd:statement.end,filed:statement.filed,filingUrl:statement.filingUrl}}/> : null}
    {issuer ? <VetoInvestValuation key={symbol} symbol={symbol} reportedShares={result?.ok?result.reportedShares??null:null} annual={result?.ok?result.statements[0]??null:null} /> : null}
  </main>;
}
