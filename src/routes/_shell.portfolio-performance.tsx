import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { summarizePortfolioPerformance } from "@/domain/veto-portfolio-performance";
import { useI18n } from "@/lib/i18n";
import "@/components/markets/veto-portfolio-what-if.css";

type Performance = ReturnType<typeof summarizePortfolioPerformance>;
const CURRENCIES = ["USD", "EUR", "GBP", "CHF", "JPY", "CAD"] as const;
type Currency = (typeof CURRENCIES)[number];

export const Route = createFileRoute("/_shell/portfolio-performance")({
  head: () => ({ meta: [{ title: "VETO Portfolio — Return Analysis" }] }),
  component: PortfolioPerformance,
});

function ReturnChart({ performance, label }: { performance: Performance; label: string }) {
  const start = Date.parse(performance.openDate + "T00:00:00Z");
  const end = performance.history.at(-1)!.timeMs;
  const returns = performance.history.map(point => point.cumulativeReturn);
  const lowest = Math.min(0, ...returns);
  const highest = Math.max(0, ...returns);
  const span = Math.max(.01, highest - lowest);
  const y = (value: number) => 110 - (value - lowest) / span * 94;
  const points = [
    [16, y(0)],
    ...performance.history.map(point =>
      [16 + (point.timeMs - start) / (end - start) * 688, y(point.cumulativeReturn)]),
  ];
  return <svg role="img" aria-label={label} viewBox="0 0 720 126" className="w-full"
    preserveAspectRatio="xMidYMid meet">
    <line x1="16" y1={y(0)} x2="704" y2={y(0)} stroke="currentColor" opacity=".25" />
    <polyline fill="none" stroke="currentColor" strokeWidth="2"
      points={points.map(([x, v]) => `${x!.toFixed(2)},${v!.toFixed(2)}`).join(" ")} />
  </svg>;
}

function PortfolioPerformance() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const tr = (en: string, translated: string) => ru ? translated : en;
  const [csv, setCsv] = useState("");
  const [currency, setCurrency] = useState<Currency>("USD");
  const [outcome, setOutcome] = useState<{ data: Performance; currency: Currency } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const percent = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 2 });
  const money = new Intl.NumberFormat(locale, {
    style: "currency", currency: outcome?.currency ?? currency, maximumFractionDigits: 2,
  });
  const period = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" });
  const data = outcome?.data;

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
    </header>
    <form onSubmit={calculate} className="grid gap-4 rounded-lg border border-current/20 p-4">
      <label className="grid gap-2">
        {tr("Reporting currency", "Валюта отчёта")}
        <select className="w-fit rounded border border-current/30 bg-background px-3 py-2"
          value={currency} onChange={event => { setCurrency(event.target.value as Currency); setOutcome(null); }}>
          {CURRENCIES.map(code => <option key={code}>{code}</option>)}
        </select>
      </label>
      <label className="grid gap-2">
        {tr("Portfolio valuations (CSV)", "Оценки портфеля (CSV)")}
        <textarea className="w-full resize-y rounded border border-current/30 bg-background p-3 font-mono text-sm"
          rows={7} maxLength={220_000} required value={csv} placeholder="date,value,external_flow"
          aria-describedby="portfolio-performance-format"
          onChange={event => { setCsv(event.target.value); setOutcome(null); setError(null); }} />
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
      <ReturnChart performance={data} label={tr("Flow-adjusted cumulative returns over the imported dates",
        "Накопленная доходность с учётом денежных потоков по датам оценок")} />
      <p className="text-sm text-muted-foreground">{tr("Drawdown uses the imported valuation dates. Money-weighted return is shown for the full holding period when cash flows support a unique result.",
        "Просадка рассчитана по датам импортированных оценок. Доходность по капиталу показана за весь период, когда потоки дают единственное решение.")}</p>
    </section>}
  </main>;
}
