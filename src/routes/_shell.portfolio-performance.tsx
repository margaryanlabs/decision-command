import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { LEDGER_CURRENCIES, PORTFOLIO_PERFORMANCE_TRANSFER, type LedgerCurrency } from "@/domain/veto-portfolio-ledger";
import {
  MAX_PORTFOLIO_PERFORMANCE_INPUT, MIN_MONTHLY_RISK_RETURNS, PORTFOLIO_BENCHMARK_HEADER, comparePortfolioBenchmark,
  summarizePortfolioPerformance, MIN_DAILY_TAIL_RISK_RETURNS,
  type PortfolioTailRiskCalendar,
} from "@/domain/veto-portfolio-performance";
import { NYSE_SESSION_CALENDAR } from "@/domain/veto-nyse-session-calendar";
import { useI18n } from "@/lib/i18n";
import {localPortfolioIntelligence} from "@/domain/veto-portfolio-local-intelligence";
import "@/components/markets/veto-portfolio-what-if.css";

type Performance = ReturnType<typeof summarizePortfolioPerformance>;
type Benchmark = ReturnType<typeof comparePortfolioBenchmark>;

export const Route = createFileRoute("/_shell/portfolio-performance")({
  head: () => ({ meta: [{ title: "VETO Portfolio — Return Analysis" }] }),
  component: PortfolioPerformance,
});

function ReturnChart({ performance, benchmark, label }: {
  performance: Performance; benchmark: Benchmark | null; label: string;
}) {
  const start = Date.parse(performance.openDate + "T00:00:00Z");
  const end = performance.history.at(-1)!.timeMs;
  const portfolioPoints = [{ timeMs: start, cumulativeReturn: 0 }, ...performance.history];
  const benchmarkPoints = benchmark?.points ?? [];
  const returns = [...portfolioPoints, ...benchmarkPoints].map(point => point.cumulativeReturn);
  const lowest = Math.min(0, ...returns);
  const highest = Math.max(0, ...returns);
  const span = Math.max(.01, highest - lowest);
  const y = (value: number) => 110 - (value - lowest) / span * 94;
  const plot = (points: typeof benchmarkPoints) => points.map(point => {
    const x = 16 + (point.timeMs - start) / (end - start) * 688;
    return `${x.toFixed(2)},${y(point.cumulativeReturn).toFixed(2)}`;
  }).join(" ");
  return <svg role="img" aria-label={label} viewBox="0 0 720 126" className="w-full"
    preserveAspectRatio="xMidYMid meet">
    <line x1="16" y1={y(0)} x2="704" y2={y(0)} stroke="currentColor" opacity=".25" />
    <polyline fill="none" stroke="currentColor" strokeWidth="2" points={plot(portfolioPoints)} />
    {benchmark && <polyline fill="none" stroke="currentColor" strokeWidth="2" opacity=".65"
      strokeDasharray="6 4" points={plot(benchmarkPoints)} />}
  </svg>;
}

function PerformanceComparison({ performance, currency }: { performance: Performance; currency: LedgerCurrency }) {
  const { locale } = useI18n();
  const tr = (en: string, ru: string) => locale === "ru" ? ru : en;
  const [source, setSource] = useState("");
  const [csv, setCsv] = useState("");
  const [result, setResult] = useState<Benchmark | null>(null);
  const [error, setError] = useState<string | null>(null);
  const percent = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 2 });
  const points = new Intl.NumberFormat(locale, { maximumFractionDigits: 2, signDisplay: "exceptZero" });
  const decimal = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  const calendar = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" });
  const risk = result?.risk;

  function compare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setResult(null);
    setError(null);
    try {
      if (!source.trim()) throw Error("MISSING_BENCHMARK_SOURCE");
      setResult(comparePortfolioBenchmark(performance, csv, currency));
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "INVALID_INPUT");
    }
  }

  const errors: Record<string, string> = {
    MISSING_BENCHMARK_SOURCE: tr("Enter the index name or source.", "Укажите название индекса или источник."),
    MISSING_BENCHMARK_ENDPOINTS: tr(`Include closing index levels for ${performance.openDate} and ${performance.closeDate}.`,
      `Включите уровни индекса на закрытие за ${performance.openDate} и ${performance.closeDate}.`),
    BENCHMARK_CURRENCY_MISMATCH: tr(`Every row must be in ${currency}.`, `Все строки должны быть в валюте ${currency}.`),
    INVALID_HEADER: tr(`Use the header ${PORTFOLIO_BENCHMARK_HEADER}.`, `Используйте заголовок ${PORTFOLIO_BENCHMARK_HEADER}.`),
    INVALID_OBSERVATION_COUNT: tr("Enter 2–3,661 dated index levels.", "Введите от 2 до 3 661 уровня индекса с датами."),
    INVALID_DATE: tr("Each row needs three columns and a valid date.", "В каждой строке нужны три столбца и корректная дата."),
    DATES_MUST_INCREASE: tr("Dates must be unique and in ascending order.", "Даты должны быть уникальными и идти по возрастанию."),
    INVALID_AMOUNT: tr("Use decimal index levels with a dot as the decimal separator.", "Для дробных уровней индекса используйте точку."),
    INVALID_BENCHMARK_LEVEL: tr("Index levels must be positive.", "Уровни индекса должны быть положительными."),
    INPUT_TOO_LARGE: tr("The benchmark import is too large.", "Данные бенчмарка превышают допустимый размер."),
  };

  return <>
    <ReturnChart performance={performance} benchmark={result} label={result
      ? tr("Portfolio and benchmark cumulative returns", "Накопленная доходность портфеля и бенчмарка")
      : tr("Flow-adjusted cumulative returns over the imported dates", "Накопленная доходность с учётом денежных потоков по датам оценок")} />
    {result && <section aria-label={tr("Benchmark results", "Результаты сравнения")} className="grid gap-3">
      <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
        <li className="flex items-center gap-2"><span aria-hidden className="w-5 border-t-2 border-current" />{tr("Portfolio TWR", "Доходность портфеля (TWR)")}</li>
        <li className="flex min-w-0 items-center gap-2"><span aria-hidden className="w-5 shrink-0 border-t-2 border-dashed border-current opacity-65" />
          <span className="break-all">{source.trim()}</span></li>
      </ul>
      <dl className="grid grid-cols-1 gap-3 min-[540px]:grid-cols-3">
        {[
          [tr("Benchmark total return", "Полная доходность бенчмарка"), percent.format(result.benchmarkReturn)],
          [tr("Portfolio minus benchmark", "Портфель минус бенчмарк"), points.format(result.excessReturn * 100) + tr(" pp", " п. п.")],
          [tr("Matched valuation dates", "Совпавшие даты оценок"), `${result.matchedDates} / ${result.valuationDates}`],
        ].map(([label, value]) => <div key={label} className="min-w-0 rounded border border-current/15 p-3">
          <dt className="text-sm text-muted-foreground">{label}</dt>
          <dd className="break-words font-medium tabular-nums">{value}</dd>
        </div>)}
      </dl>
      {risk && <div className="grid gap-2 border-t border-current/15 pt-3">
        <h3 className="font-medium">{tr("Benchmark-relative risk", "Риск относительно бенчмарка")}</h3>
        {risk.status === "ready" && <>
          <p className="text-sm text-muted-foreground">
            {calendar.format(new Date(risk.start))} – {calendar.format(new Date(risk.end))} ·{" "}
            {tr(`${risk.months} monthly returns`, `Месячные доходности: ${risk.months}`)}
          </p>
          <dl className="grid grid-cols-1 gap-3 min-[540px]:grid-cols-2">
            {[
              [tr("Annualized tracking error", "Ошибка слежения в годовом выражении"), percent.format(risk.trackingError)],
              [tr("Information ratio", "Коэффициент информации"),
                risk.informationRatio === null ? "—" : decimal.format(risk.informationRatio)],
            ].map(([label, value]) => <div key={label} className="min-w-0 rounded border border-current/15 p-3">
              <dt className="text-sm text-muted-foreground">{label}</dt>
              <dd className="break-words font-medium tabular-nums">{value}</dd>
            </div>)}
          </dl>
          {risk.informationRatio === null && <p className="text-sm text-muted-foreground">
            {tr("The information ratio is undefined at zero tracking error.",
              "При нулевой ошибке слежения коэффициент информации не определён.")}
          </p>}
        </>}
        {risk.status === "insufficient" && <p className="text-sm text-muted-foreground">
          {tr(`${risk.months} of ${MIN_MONTHLY_RISK_RETURNS} required consecutive monthly returns available.`,
            `Доступно последовательных месячных доходностей: ${risk.months} из ${MIN_MONTHLY_RISK_RETURNS}.`)}
        </p>}
        {risk.status === "out-of-range" && <p className="text-sm text-muted-foreground">
          {tr("Monthly returns exceed the risk calculation range.", "Месячные доходности выходят за диапазон расчёта риска.")}
        </p>}
        <p className="text-sm text-muted-foreground">
          {tr("Uses the latest common observation within seven days of each completed month-end. The information ratio divides annualized average active return by tracking error.",
            "Для каждого завершённого месяца используется последняя общая оценка в пределах семи дней до конца месяца. Коэффициент информации делит среднюю активную доходность в годовом выражении на ошибку слежения.")}
        </p>
      </div>}
    </section>}
    <details className="rounded border border-current/20 p-3">
      <summary className="cursor-pointer font-medium">{tr("Compare with a benchmark", "Сравнить с бенчмарком")}</summary>
      <form onSubmit={compare} className="mt-3 grid gap-3">
        <label className="grid gap-2">
          {tr("Index name or source", "Название индекса или источник")}
          <input className="w-full rounded border border-current/30 bg-background p-2" maxLength={100}
            required value={source} onChange={event => { setSource(event.target.value); setResult(null); setError(null); }} />
        </label>
        <label className="grid gap-2">
          {tr("Closing index levels (CSV)", "Уровни индекса на закрытие (CSV)")}
          <textarea className="w-full resize-y rounded border border-current/30 bg-background p-3 font-mono text-sm"
            rows={4} maxLength={MAX_PORTFOLIO_PERFORMANCE_INPUT} value={csv} required
            placeholder={PORTFOLIO_BENCHMARK_HEADER} aria-describedby="portfolio-benchmark-format"
            onChange={event => { setCsv(event.target.value); setResult(null); setError(null); }} />
        </label>
        <p id="portfolio-benchmark-format" className="text-sm text-muted-foreground">
          {tr(`Use a total-return index that includes distributions, with closing levels in ${currency}. The comparison needs both portfolio period endpoints and plots benchmark levels on matching dates. Input stays in this browser.`,
            `Используйте индекс полной доходности с учётом выплат. Укажите уровни на закрытие в валюте ${currency}, включая обе границы периода портфеля. На графике показаны совпадающие даты. Данные остаются в браузере.`)}
        </p>
        <div className="flex flex-wrap gap-2">
          <button type="submit" className="rounded border border-current/40 px-3 py-2 font-medium focus-visible:outline-2">
            {tr("Compare returns", "Сравнить доходность")}
          </button>
          {result && <button type="button" className="rounded border border-current/20 px-3 py-2 focus-visible:outline-2"
            onClick={() => setResult(null)}>{tr("Remove comparison", "Убрать сравнение")}</button>}
        </div>
        {error && <p role="alert">{errors[error] ?? tr("Check the benchmark CSV.", "Проверьте CSV бенчмарка.")}</p>}
      </form>
    </details>
  </>;
}

function HistoricalTailRisk({ risk, basis, onBasisChange }: {
  risk: ReturnType<typeof localPortfolioIntelligence>["tailRisk"];
  basis: PortfolioTailRiskCalendar;
  onBasisChange: (basis: PortfolioTailRiskCalendar) => void;
}) {
  const { locale } = useI18n();
  const tr = (en: string, ru: string) => locale === "ru" ? ru : en;
  const percent = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 2 });
  const calendar = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" });
  const sessionBasis = basis === "XNYS";
  const coverage = risk.status === "ready" || risk.status === "insufficient" || risk.status === "out-of-range"
    ? risk : null;
  return <section aria-labelledby="portfolio-tail-risk-heading" className="grid gap-3 border-t border-current/15 pt-4">
    <h3 id="portfolio-tail-risk-heading" className="font-medium">{tr("Historical downside risk", "Исторический риск потерь")}</h3>
    <label className="grid gap-1 text-sm min-[540px]:max-w-80">
      {tr("Valuation calendar", "Календарь оценок")}
      <select className="w-full rounded border border-current/20 bg-background px-2 py-2"
        aria-describedby="portfolio-tail-risk-basis" value={basis}
        onChange={event => onBasisChange(event.target.value === "XNYS" ? "XNYS" : "UTC_DAY")}>
        <option value="UTC_DAY">{tr("Every day (UTC)", "Каждый день (UTC)")}</option>
        <option value="XNYS">{tr("NYSE session close", "Закрытие сессии NYSE")}</option>
      </select>
    </label>
    <p id="portfolio-tail-risk-basis" className="text-sm text-muted-foreground">
      {sessionBasis ? <>{tr("Use NYSE closing valuations dated in New York. Early closes count as sessions.",
        "Используйте оценки на закрытие NYSE по местной дате Нью-Йорка. Укороченные сессии учитываются.")}{" "}
        <a href={NYSE_SESSION_CALENDAR.sourceUrl} target="_blank" rel="noreferrer" className="underline">
          {tr("NYSE calendar", "Календарь NYSE")}
        </a></> : tr("Uses adjacent UTC calendar dates.", "Используются соседние календарные даты UTC.")}
    </p>
    {risk.status === "ready" && <>
      <p className="text-sm text-muted-foreground">
        {calendar.format(new Date(risk.firstDate))} – {calendar.format(new Date(risk.lastDate))} ·{" "}
        {sessionBasis ? tr(`${risk.observations} session returns`, `Доходностей за сессию: ${risk.observations}`)
          : tr(`${risk.observations} daily returns`, `Дневных доходностей: ${risk.observations}`)}
      </p>
      <dl className="grid grid-cols-1 gap-3 min-[540px]:grid-cols-2">
        {([
          [sessionBasis ? tr("1-session VaR", "VaR за 1 сессию") : tr("1-day VaR", "VaR за 1 день"), risk.valueAtRisk],
          [sessionBasis ? tr("1-session expected shortfall", "Ожидаемые потери в хвосте за 1 сессию")
            : tr("1-day expected shortfall", "Ожидаемые потери в хвосте за 1 день"), risk.expectedShortfall],
        ] as const).map(([label, metric]) => <div key={label} className="min-w-0 rounded border border-current/15 p-3">
          <dt className="text-sm text-muted-foreground">{label + " · " + percent.format(risk.confidence)}</dt>
          <dd className="font-medium tabular-nums">{percent.format(metric)}</dd>
        </div>)}
      </dl>
    </>}
    {risk.status === "insufficient" && <p className="text-sm text-muted-foreground" role="status">
      {tr(`Eligible returns: ${risk.observations} of ${MIN_DAILY_TAIL_RISK_RETURNS} required.`,
        `Подходящих доходностей: ${risk.observations} из ${MIN_DAILY_TAIL_RISK_RETURNS} необходимых.`)}
    </p>}
    {risk.status === "calendar-out-of-range" && <p className="text-sm text-muted-foreground" role="status">
      {tr(`NYSE calendar coverage is ${NYSE_SESSION_CALENDAR.from} through ${NYSE_SESSION_CALENDAR.through}.`,
        `Календарь NYSE доступен с ${NYSE_SESSION_CALENDAR.from} по ${NYSE_SESSION_CALENDAR.through}.`)}
    </p>}
    {risk.status === "non-session-mark" && <p className="text-sm text-muted-foreground" role="status">
      {tr(`The valuation on ${calendar.format(new Date(risk.date))} falls outside the NYSE session calendar.`,
        `Оценка за ${calendar.format(new Date(risk.date))} приходится на день без сессии NYSE.`)}
    </p>}
    {coverage && coverage.excludedIntervals > 0 && <p className="text-sm text-muted-foreground">
      {tr(`Excluded intervals: ${coverage.excludedIntervals}. Missing valuations: ${coverage.missingMarks}.`,
        `Исключено интервалов: ${coverage.excludedIntervals}. Пропущено оценок: ${coverage.missingMarks}.`)}
    </p>}
    {risk.status === "out-of-range" && <p className="text-sm text-muted-foreground">
      {tr("Reported returns exceed the calculation range.", "Доходности выходят за диапазон расчёта.")}
    </p>}
    <p className="text-sm text-muted-foreground">
      {tr("Returns account for external flows. Expected shortfall is the mean loss in the worst 5% of returns. A negative loss estimate represents a gain in the sample. Future losses can exceed these estimates.",
        "Доходность учитывает внешние потоки. Expected Shortfall показывает средний убыток в худших 5% наблюдений. Отрицательная оценка потерь означает прибыль в выборке. Будущие потери могут превысить эти оценки.")}
    </p>
  </section>;
}

function PortfolioPerformance() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const tr = (en: string, translated: string) => ru ? translated : en;
  const [csv, setCsv] = useState("");
  const [tailRiskBasis, setTailRiskBasis] = useState<PortfolioTailRiskCalendar>("UTC_DAY");
  const [currency, setCurrency] = useState<LedgerCurrency>("USD");
  const [outcome, setOutcome] = useState<{ data: Performance; currency: LedgerCurrency } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ledgerOmittedDates, setLedgerOmittedDates] = useState<number | null>(null);

  useEffect(() => {
    let raw: string | null;
    try {
      raw = window.sessionStorage.getItem(PORTFOLIO_PERFORMANCE_TRANSFER);
      if (raw === null) return;
      window.sessionStorage.removeItem(PORTFOLIO_PERFORMANCE_TRANSFER);
    } catch {
      return;
    }
    try {
      const transfer = JSON.parse(raw) as Partial<{ currency: LedgerCurrency; csv: string; omittedDates: number }> | null;
      if (!transfer?.currency || !LEDGER_CURRENCIES.includes(transfer.currency) || typeof transfer.csv !== "string" ||
          transfer.omittedDates === undefined || !Number.isInteger(transfer.omittedDates) ||
          transfer.omittedDates < 0 || transfer.omittedDates > 3661) throw Error("INVALID_TRANSFER");
      setCsv(transfer.csv);
      setCurrency(transfer.currency);
      setLedgerOmittedDates(transfer.omittedDates);
      setOutcome({ data: summarizePortfolioPerformance(transfer.csv), currency: transfer.currency });
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "INVALID_TRANSFER");
    }
  }, []);
  const percent = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 2 });
  const money = new Intl.NumberFormat(locale, {
    style: "currency", currency: outcome?.currency ?? currency, maximumFractionDigits: 2,
  });
  const period = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" });
  const data = outcome?.data;
  const intelligence=useMemo(()=>data?localPortfolioIntelligence(data,tailRiskBasis):null,[data,tailRiskBasis]);

  function calculate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setOutcome(null);
    try {
      setOutcome({ data: summarizePortfolioPerformance(csv), currency });
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "INVALID_INPUT");
    }
  }

  const errors: Record<string, string> = {
    INPUT_TOO_LARGE: tr("The import is too large.", "Слишком большой файл."),
    INVALID_HEADER: tr("Use the header date,value,external_flow.", "Используйте заголовок date,value,external_flow."),
    INVALID_DATE: tr("Enter valid dates as YYYY-MM-DD.", "Введите корректные даты в формате ГГГГ-ММ-ДД."),
    DATES_MUST_INCREASE: tr("Dates must be unique and in ascending order.", "Даты должны быть уникальными и идти по возрастанию."),
    INVALID_AMOUNT: tr("Enter plain decimal amounts with a dot as the decimal separator.", "Введите суммы с точкой в качестве десятичного разделителя."),
    INVALID_VALUATION: tr("Portfolio value before and after a cash flow must be nonnegative.", "Стоимость до и после денежного потока должна быть неотрицательной."),
    INVALID_OPENING_MARK: tr("The first row requires a positive value and zero external flow.", "В первой строке нужна положительная стоимость и нулевой денежный поток."),
    INVALID_OBSERVATION_COUNT: tr("Enter 2–3,661 dated valuations.", "Введите от 2 до 3 661 оценок с датами."),
    RETURN_AFTER_FULL_LOSS: tr("Start a separate period after the portfolio is fully depleted.", "После полного исчерпания портфеля начните новый период."),
    RETURN_RANGE_EXCEEDED: tr("The supplied valuations exceed the calculation range.", "Введённые оценки выходят за диапазон расчёта."),
    INVALID_TRANSFER: tr("Could not import the ledger valuations.", "Не удалось импортировать оценки из журнала."),
  };

  return <main className="veto-portfolio-what-if">
    <header>
      <nav className="flex flex-wrap gap-4" aria-label={tr("Portfolio analysis", "Анализ портфеля")}>
        <Link to="/portfolio-scenarios">{tr("Portfolio What-If", "Сценарии портфеля")}</Link>
        <Link to="/portfolio-ledger">{tr("Holdings & Ledger", "Позиции и журнал")}</Link>
      </nav>
      <h1>{tr("Portfolio Performance", "Доходность портфеля")}</h1>
      <p>{tr("Measure returns from your own portfolio valuations and external cash flows.",
        "Рассчитайте доходность по своим оценкам портфеля и внешним денежным потокам.")}</p>
      {ledgerOmittedDates !== null && <p role="status">
        {tr("Source: ledger closing valuations. Cash flows are counted at the end of each recorded date.",
          "Источник — итоговые оценки журнала. Денежные потоки учитываются на конец указанного дня.")}
        {ledgerOmittedDates > 0 && " " + tr(
          `Dates with missing valuations omitted: ${ledgerOmittedDates}.`,
          `Пропущено дат без полной оценки: ${ledgerOmittedDates}.`)}
      </p>}
    </header>
    <form onSubmit={calculate} className="grid gap-4 rounded-lg border border-current/20 p-4">
      <label className="grid gap-2">
        {tr("Reporting currency", "Валюта отчёта")}
        <select className="w-fit rounded border border-current/30 bg-background px-3 py-2"
          value={currency} onChange={event => {
            setCurrency(event.target.value as LedgerCurrency); setOutcome(null); setLedgerOmittedDates(null);
          }}>
          {LEDGER_CURRENCIES.map(code => <option key={code}>{code}</option>)}
        </select>
      </label>
      <label className="grid gap-2">
        {tr("Portfolio valuations (CSV)", "Оценки портфеля (CSV)")}
        <textarea className="w-full resize-y rounded border border-current/30 bg-background p-3 font-mono text-sm"
          rows={7} maxLength={MAX_PORTFOLIO_PERFORMANCE_INPUT} required value={csv} placeholder="date,value,external_flow"
          aria-describedby="portfolio-performance-format"
          onChange={event => { setCsv(event.target.value); setOutcome(null); setError(null); setLedgerOmittedDates(null); }} />
      </label>
      <p id="portfolio-performance-format" className="text-sm text-muted-foreground">
        {tr("Enter each valuation after the day's external cash flow, in a single currency. Use positive deposits, negative withdrawals and zero when there is no flow. Include a valuation for every cash-flow date. Input stays in this browser.",
          "Укажите стоимость после внешнего потока за день в одной валюте. Пополнения положительные, выводы отрицательные, при отсутствии потока укажите ноль. Включите оценку на каждую дату потока. Данные остаются в браузере.")}
      </p>
      <button type="submit" className="w-fit rounded border border-current/40 px-4 py-2 font-medium focus-visible:outline-2">
        {tr("Calculate performance", "Рассчитать доходность")}
      </button>
      {error && <p role="alert">{errors[error] ?? tr("Check the valuation format.", "Проверьте формат оценок.")}</p>}
    </form>
    {data && <section aria-label={tr("Performance results", "Результаты расчёта")} className="grid gap-4 rounded-lg border border-current/20 p-4">
      <h2>{period.format(new Date(data.openDate))} – {period.format(new Date(data.closeDate))}</h2>
      <dl className="grid grid-cols-1 gap-3 min-[540px]:grid-cols-3">
        {[
          [tr("Time-weighted return", "Взвешенная по времени"), percent.format(data.timeWeightedReturn)],
          [tr("Money-weighted return · period", "Взвешенная по капиталу · период"),
            data.moneyWeightedReturn === null ? "—" : percent.format(data.moneyWeightedReturn)],
          [tr("Maximum observed drawdown", "Максимальная наблюдаемая просадка"), percent.format(data.maxDrawdown)],
          [tr("Closing valuation", "Стоимость на конец"), money.format(data.closingValue)],
          [tr("Net external flows", "Чистые внешние потоки"), money.format(data.netFlows)],
          [tr("Value change after flows", "Изменение стоимости без потоков"), money.format(data.netPerformance)],
        ].map(([label, metric]) => <div key={label} className="min-w-0 rounded border border-current/15 p-3">
          <dt className="text-sm text-muted-foreground">{label}</dt>
          <dd className="break-words font-medium tabular-nums">{metric}</dd>
        </div>)}
      </dl>
      {intelligence&&<section aria-label={tr("VETO intelligence — local evidence review","VETO Intelligence — локальная проверка данных")} className="grid gap-2 border-t border-current/15 pt-4">
        <h3 className="font-medium">{tr("VETO Intelligence · local evidence review","VETO Intelligence · локальная проверка данных")}</h3>
        <p className="text-sm text-muted-foreground">{tr("Descriptive analysis of your imported valuations only. Not independently verified account data. No data is sent to AI or a server.","Описательный анализ только введённых вами оценок. Данные счёта независимо не проверены. Данные не отправляются в AI или на сервер.")}</p>
        <p className="text-sm">{tr("Valuation intervals: ","Интервалов оценок: ")}{intelligence.observations}
          {intelligence.incompleteDates !== null && <> · {tailRiskBasis === "XNYS"
            ? tr("Missing NYSE session marks: ","Пропущено оценок по сессиям NYSE: ")
            : tr("Missing calendar dates: ","Пропущенных календарных дат: ")}{intelligence.incompleteDates}</>}
        </p>
        {!intelligence.moneyWeightedAvailable&&<p className="text-sm">{tr("A unique money-weighted return is unavailable.","Однозначная доходность по капиталу недоступна.")}</p>}
        <p className="text-sm text-muted-foreground">{tr("Holdings verification and forward-risk validation are missing. Historical returns cannot establish future performance.","Не хватает проверки состава портфеля и будущих рисков. Историческая доходность не доказывает будущую результативность.")}</p>
      </section>}
      <PerformanceComparison performance={data} currency={currency} />
      {intelligence && <HistoricalTailRisk risk={intelligence.tailRisk} basis={tailRiskBasis} onBasisChange={setTailRiskBasis} />}
      <p className="text-sm text-muted-foreground">{tr("Drawdown uses the imported valuation dates. Money-weighted return is shown for the full holding period when cash flows support a unique result.",
        "Просадка рассчитана по датам импортированных оценок. Доходность по капиталу показана за весь период, когда потоки дают единственное решение.")}</p>
    </section>}
  </main>;
}
