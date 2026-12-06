import { Link, useNavigate } from "@tanstack/react-router";
import { useMemo, useState, type FormEvent } from "react";
import { ASSETS } from "@/domain/asset-catalog";
import { researchInstrument } from "@/domain/veto-global-instrument-registry";
import { isPortfolioScenarioSymbol } from "@/domain/veto-portfolio-what-if";
import {
  LEDGER_CURRENCIES, LEDGER_HEADER, LEDGER_MAX_INPUT, LedgerError, PORTFOLIO_PERFORMANCE_TRANSFER,
  convertLedgerToPerformance, summarizePortfolioLedger,
  type LedgerCurrency,
} from "@/domain/veto-portfolio-ledger";
import { useI18n } from "@/lib/i18n";
import "@/components/markets/veto-portfolio-what-if.css";
import "@/components/markets/veto-portfolio-ledger.css";

const listings = Object.values(ASSETS).flatMap(asset => {
  const instrument = researchInstrument(asset);
  return instrument?.mic && instrument.currency
    ? [{ id: instrument.id, symbol: instrument.symbol, venue: instrument.venue, currency: instrument.currency }]
    : [];
}).sort((a, b) => a.symbol.localeCompare(b.symbol));
const listingById = new Map(listings.map(listing => [listing.id, listing]));

const eventNames = {
  DEPOSIT: ["Deposit", "Пополнение"],
  WITHDRAWAL: ["Withdrawal", "Снятие"],
  BUY: ["Buy", "Покупка"],
  SELL: ["Sell", "Продажа"],
  DIVIDEND: ["Dividend", "Дивиденд"],
  FEE: ["Fee", "Комиссия"],
  SPLIT: ["Split", "Сплит"],
  MARK: ["Valuation", "Оценка"],
} as const;
type EventType = keyof typeof eventNames;
type Ledger = ReturnType<typeof summarizePortfolioLedger>;
const storageKey = "veto-portfolio-ledger-v1";

export function PortfolioLedger({ overview = false }: { overview?: boolean }) {
  const { locale } = useI18n();
  const navigate = useNavigate();
  const ru = locale === "ru";
  const tr = (en: string, translated: string) => ru ? translated : en;
  const [base, setBase] = useState<LedgerCurrency>("USD");
  const [committed, setCommitted] = useState(LEDGER_HEADER);
  const [csv, setCsv] = useState(LEDGER_HEADER);
  const [report, setReport] = useState<Ledger | null>(null);
  const [eventType, setEventType] = useState<EventType>("DEPOSIT");
  const [symbol, setSymbol] = useState(listings[0]?.id ?? "");
  const [cashCurrency, setCashCurrency] = useState<LedgerCurrency>("USD");
  const [notice, setNotice] = useState("");
  const [confirmForget,setConfirmForget]=useState(false);
  const [error, setError] = useState<LedgerError | null>(null);
  const performance = useMemo(() => report ? convertLedgerToPerformance(report.valuations) : null, [report]);
  const draftDirty=csv!==committed;

  const hasListing = eventType !== "DEPOSIT" && eventType !== "WITHDRAWAL" && eventType !== "FEE";
  const hasPrice = eventType === "BUY" || eventType === "SELL" || eventType === "MARK";
  const hasFees = eventType === "BUY" || eventType === "SELL" || eventType === "DIVIDEND";
  const currency = hasListing ? listingById.get(symbol)?.currency ?? base : cashCurrency;
  const money = new Intl.NumberFormat(locale, { style: "currency", currency: base, maximumFractionDigits: 2 });
  const units = new Intl.NumberFormat(locale, { maximumFractionDigits: 8 });
  const amount = (value: number | null) => value === null ? "—" : money.format(value);

  function apply(next: string, nextBase = base) {
    setNotice("");
    setError(null);
    try {
      const result = summarizePortfolioLedger(next, nextBase, listings);
      setBase(nextBase);
      if (nextBase !== base) setCashCurrency(nextBase);
      const clean = next.replace(/^\ufeff/, "").trim();
      setCommitted(clean);
      setCsv(clean);
      setReport(result);
    } catch (problem) {
      setError(problem instanceof LedgerError ? problem : new LedgerError("INVALID_IMPORT"));
    }
  }

  function addEvent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(draftDirty)return;
    const fields = new FormData(event.currentTarget);
    const value = (key: string) => String(fields.get(key) ?? "").trim();
    const line = [
      value("date"), eventType, hasListing ? symbol : "", value("quantity"), value("price"), value("fee"),
      eventType !== "SPLIT" ? currency : "", eventType === "SPLIT" ? "" : currency === base ? "1" : value("fx"),
    ].join(",");
    apply(committed + "\n" + line);
  }

  function save() {
    if(draftDirty||!report)return;
    setNotice("");
    setError(null);
    try {
      window.localStorage.setItem(storageKey, JSON.stringify({ base, csv: committed }));
      setNotice(tr("Ledger saved in this browser.", "Журнал сохранён в этом браузере."));
    } catch {
      setError(new LedgerError("STORAGE_UNAVAILABLE"));
    }
  }

  function restore() {
    if(draftDirty)return;
    setNotice("");
    setError(null);
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (raw === null) {
        setNotice(tr("No saved ledger in this browser.", "В этом браузере нет сохранённого журнала."));
        return;
      }
      const item = JSON.parse(raw) as { base?: LedgerCurrency; csv?: string } | null;
      if (!item?.base || !LEDGER_CURRENCIES.includes(item.base) || typeof item.csv !== "string") {
        setError(new LedgerError("INVALID_IMPORT"));
        return;
      }
      apply(item.csv, item.base);
    } catch {
      setError(new LedgerError("STORAGE_UNAVAILABLE"));
    }
  }

  function forgetSaved(){
    setNotice("");
    setError(null);
    try{window.localStorage.removeItem(storageKey);setConfirmForget(false);setError(null);setNotice(tr("Saved browser copy removed. The open ledger is unchanged.","Сохранённая копия браузера удалена. Открытый журнал не изменён."));}
    catch{setError(new LedgerError("STORAGE_UNAVAILABLE"));}
  }

  async function openPerformance() {
    if (draftDirty||performance?.status !== "ready") return;
    setNotice("");
    setError(null);
    try {
      window.sessionStorage.setItem(PORTFOLIO_PERFORMANCE_TRANSFER, JSON.stringify({
        currency: base, csv: performance.csv, omittedDates: performance.omittedDates,
      }));
      await navigate({ to: "/portfolio-performance" });
    } catch {
      try{window.sessionStorage.removeItem(PORTFOLIO_PERFORMANCE_TRANSFER);}catch{/* Storage may be unavailable. */}
      setError(new LedgerError("PERFORMANCE_TRANSFER_FAILED"));
    }
  }

  const messages: Record<string, [string, string]> = {
    INVALID_NUMBER: ["Use positive decimal numbers with a dot and up to 8 fractional digits.", "Введите положительные числа с точкой и до 8 знаков после неё."],
    INVALID_CURRENCY: ["Use the listing currency for instrument events.", "Для операций с инструментом используйте валюту его листинга."],
    INPUT_TOO_LARGE: ["The ledger exceeds the import size limit.", "Журнал превышает допустимый размер."],
    INVALID_HEADER: ["Use the exact column header shown in the CSV editor.", "Используйте заголовок столбцов из редактора CSV."],
    INVALID_ROW_COUNT: ["Import between 1 and 3,661 events.", "Введите от 1 до 3 661 операции."],
    INVALID_COLUMNS: ["Each row must have eight comma-separated columns.", "В каждой строке должно быть восемь столбцов через запятую."],
    INVALID_DATE_ORDER: ["Use valid dates in ascending order.", "Введите корректные даты по возрастанию."],
    INVALID_EVENT: ["Use one of the supported event types.", "Выберите поддерживаемый тип операции."],
    UNKNOWN_INSTRUMENT: ["Use an exact listing ID for instrument events and leave it blank for cash events.", "Для инструмента нужен точный ID листинга. Для движения денег поле оставьте пустым."],
    UNEXPECTED_AMOUNT: ["Check which fields apply to this event.", "Проверьте поля, применимые к этой операции."],
    NO_HOLDING: ["This event requires a recorded holding.", "Для операции нужна ранее отражённая позиция."],
    FRACTIONAL_SPLIT: ["This split cannot be represented exactly at eight decimal places.", "Этот сплит нельзя точно отразить с восемью знаками после запятой."],
    AMOUNT_LIMIT: ["The values exceed the ledger calculation range.", "Значения превышают диапазон расчёта."],
    INVALID_BASE_FX: ["Set FX to 1 for the base currency.", "Для базовой валюты укажите курс 1."],
    BELOW_PRECISION: ["The converted trade amount rounds to zero.", "Сумма сделки после конвертации округляется до нуля."],
    INSUFFICIENT_UNITS: ["The sale exceeds the recorded quantity.", "Продажа превышает количество в журнале."],
    INSUFFICIENT_CASH: ["The operation exceeds recorded cash. Enter the funding first.", "Операция превышает остаток. Сначала отразите пополнение."],
    STORAGE_UNAVAILABLE: ["This browser could not access local storage.", "Браузер не смог открыть локальное хранилище."],
    INVALID_IMPORT: ["The saved or imported data could not be read.", "Не удалось прочитать сохранённые или импортированные данные."],
    PERFORMANCE_TRANSFER_FAILED: ["Could not open performance with this ledger.", "Не удалось открыть доходность по этому журналу."],
  };

  return <main className="veto-portfolio-what-if veto-portfolio-ledger">
    <header>
      <nav className="veto-portfolio-ledger__links" aria-label={tr("Portfolio analysis", "Анализ портфеля")}>
        {!overview && <Link to="/portfolio">{tr("Overview", "Обзор")}</Link>}
        <Link to="/portfolio-scenarios">{tr("What-If", "Сценарии")}</Link>
        <Link to="/portfolio-performance">{tr("Performance", "Доходность")}</Link>
      </nav>
      <h1>{overview ? tr("VETO Portfolio", "Портфель VETO") : tr("Holdings & Ledger", "Позиции и журнал")}</h1>
      <p>{tr("Reconcile cash, listed positions and weighted-average research cost from your own transactions.",
        "Сверяйте остаток денег, биржевые позиции и средневзвешенную себестоимость по своим операциям.")}</p>
    </header>

    <div className="veto-portfolio-ledger__controls">
      <label className="veto-portfolio-ledger__field">{tr("Base currency", "Базовая валюта")}
        <select value={base} disabled={report !== null||draftDirty} onChange={event => {
          const next = event.target.value as LedgerCurrency;
          setBase(next); setCashCurrency(next);
        }}>{LEDGER_CURRENCIES.map(code => <option key={code}>{code}</option>)}</select>
      </label>
      <button type="button" disabled={!report||draftDirty} onClick={save}>{tr("Save on this device", "Сохранить на устройстве")}</button>
      <button type="button" disabled={draftDirty} onClick={restore}>{tr("Restore saved ledger", "Загрузить сохранённый журнал")}</button>
      <button type="button" aria-expanded={confirmForget} onClick={()=>setConfirmForget(v=>!v)}>{tr("Remove saved copy","Удалить сохранённую копию")}</button>
      {confirmForget&&<div role="group" aria-label={tr("Confirm browser storage removal","Подтверждение удаления копии")}><small>{tr("Remove only the saved copy from this browser?","Удалить только сохранённую копию в этом браузере?")}</small><button type="button" onClick={forgetSaved}>{tr("Remove copy","Удалить копию")}</button><button type="button" onClick={()=>setConfirmForget(false)}>{tr("Cancel","Отмена")}</button></div>}
      {report && <button type="button" disabled={draftDirty} onClick={() => {
        setCommitted(LEDGER_HEADER); setCsv(LEDGER_HEADER); setReport(null); setError(null);
        setNotice(tr("Started a blank ledger. Your saved copy is still available.", "Открыт пустой журнал. Сохранённая копия доступна."));
      }}>{tr("Start blank", "Новый журнал")}</button>}
    </div>
    <small>{tr("Optional browser storage, not a private account vault. Anyone with access to this browser profile may read the saved copy. Imported currencies are converted at each supplied rate.",
      "Сохранение в браузере по выбору, не защищённое хранилище аккаунта. Копию может прочитать любой с доступом к профилю браузера. Валюты переводятся по указанному курсу каждой операции.")}</small>
    {notice && !error && <p role="status" data-veto-feedback="notice">{notice}</p>}
    {error && <p className="veto-portfolio-ledger__error" role="alert" data-veto-feedback="error">
      {error.row && tr("CSV row ", "Строка CSV ") + error.row + " · "}
      {messages[error.code]?.[ru ? 1 : 0] ?? messages["INVALID_IMPORT"]?.[ru ? 1 : 0]}
    </p>}

    <section className="veto-portfolio-ledger__panel" aria-labelledby="portfolio-ledger-edit">
      <h2 id="portfolio-ledger-edit">{tr("Record an event", "Добавить операцию")}</h2>
      <form className="veto-portfolio-ledger__form" onSubmit={addEvent}>
        <label className="veto-portfolio-ledger__field">{tr("Date", "Дата")}<input type="date" name="date" required /></label>
        <label className="veto-portfolio-ledger__field">{tr("Event", "Операция")}
          <select value={eventType} onChange={event => setEventType(event.target.value as EventType)}>
            {(Object.keys(eventNames) as EventType[]).map(type =>
              <option key={type} value={type}>{eventNames[type][ru ? 1 : 0]}</option>)}
          </select>
        </label>
        {hasListing && <label className="veto-portfolio-ledger__field">{tr("Listing", "Листинг")}
          <select value={symbol} onChange={event => setSymbol(event.target.value)}>
            {listings.map(listing => <option key={listing.id} value={listing.id}>{listing.symbol} · {listing.venue}</option>)}
          </select>
        </label>}
        {eventType !== "MARK" && <label className="veto-portfolio-ledger__field">
          {eventType === "SPLIT" ? tr("Split ratio", "Коэффициент сплита") : hasPrice ? tr("Quantity", "Количество") : tr("Amount", "Сумма")}
          <input name="quantity" inputMode="decimal" maxLength={21} required key={eventType} />
        </label>}
        {hasPrice && <label className="veto-portfolio-ledger__field">{tr("Unit price", "Цена за единицу")}
          <input name="price" inputMode="decimal" maxLength={21} required key={eventType} />
        </label>}
        {hasFees && <label className="veto-portfolio-ledger__field">{tr("Fee or withholding", "Комиссия или удержание")}
          <input name="fee" inputMode="decimal" maxLength={21} key={eventType} />
        </label>}
        {!hasListing && <label className="veto-portfolio-ledger__field">{tr("Event currency", "Валюта операции")}
          <select value={cashCurrency} onChange={event => setCashCurrency(event.target.value as LedgerCurrency)}>
            {LEDGER_CURRENCIES.map(code => <option key={code}>{code}</option>)}
          </select>
        </label>}
        {eventType !== "SPLIT" && currency !== base && <label className="veto-portfolio-ledger__field">
          {currency} → {base} · {tr("FX rate", "Курс")}
          <input name="fx" inputMode="decimal" maxLength={21} required key={currency + base} />
        </label>}
        <button type="submit" disabled={draftDirty}>{tr("Add event", "Добавить операцию")}</button>
      </form>

      {draftDirty&&<div className="veto-ledger-draft-warning" role="status" data-ledger-draft="unvalidated">
        <p>{tr("CSV has unvalidated edits. The report below shows only the last validated ledger. Validate or discard the draft before saving, adding events or analyzing returns.","В CSV есть непроверенные правки. Отчёт ниже относится только к последней проверенной версии журнала. Проверьте или отмените черновик перед сохранением, добавлением операций или анализом доходности.")}</p>
        <button type="button" onClick={()=>{setCsv(committed);setError(null);setNotice("");}}>{tr("Discard CSV edits","Отменить правки CSV")}</button>
      </div>}
      <details>
        <summary>{tr("Import or edit CSV", "Импорт или правка CSV")}</summary>
        <form className="veto-portfolio-ledger__import" onSubmit={event => { event.preventDefault(); apply(csv); }}>
          <label className="veto-portfolio-ledger__field" htmlFor="portfolio-ledger-csv">{tr("Transaction CSV", "CSV операций")}</label>
          <textarea id="portfolio-ledger-csv" spellCheck={false} rows={6} maxLength={LEDGER_MAX_INPUT}
            value={csv} onChange={event => setCsv(event.target.value)} />
          <p><code>{LEDGER_HEADER}</code></p>
          <p>{tr("Use exact listing IDs, dates in ascending order and a dot for decimals. FX is base units per unit of event currency. A valuation uses price, currency and FX. A split uses quantity as the ratio.",
            "Используйте точные ID листингов, даты по возрастанию и точку для дробных чисел. FX — базовая валюта за единицу валюты операции. Для оценки укажите цену, валюту и курс. При сплите в количество внесите коэффициент.")}</p>
          <details>
            <summary>{tr("Supported listing IDs", "ID поддерживаемых листингов")}</summary>
            <ul className="veto-portfolio-ledger__ids">{listings.map(listing => <li key={listing.id}><code>{listing.id}</code></li>)}</ul>
          </details>
          <button type="submit">{tr("Validate & import", "Проверить и импортировать")}</button>
        </form>
      </details>
    </section>

    {report && <section className="veto-portfolio-ledger__panel" data-ledger-report={draftDirty?"previous-validated":"validated"} aria-labelledby="portfolio-ledger-result">
      <h2 id="portfolio-ledger-result">{tr("Reconciled ledger", "Сверенный журнал")} · <time dateTime={report.asOf}>{report.asOf}</time></h2>
      <p>{tr("Historical user-entered valuations, not live quotes.","Исторические оценки, введённые пользователем, а не текущие котировки.")}</p>
      <div className="veto-ledger-coverage" data-ledger-coverage={report.missingMarks>0?"partial":"complete"}><strong>{report.positions.length-report.missingMarks}/{report.positions.length}</strong> {tr("open positions valued on the report date","открытых позиций оценено на дату отчёта")}</div>
      <dl className="veto-portfolio-ledger__metrics">
        {([
          [tr("Cash", "Остаток"), report.cash],
          [tr("Open cost basis", "Себестоимость позиций"), report.bookCost],
          [tr("Realized P&L", "Реализованный результат"), report.realized],
          [tr("Net dividends", "Чистые дивиденды"), report.dividends],
          [tr("Net contributions", "Чистые пополнения"), report.contributions],
          [tr("Standalone fees", "Отдельные комиссии"), report.expenses],
          [tr("Unrealized P&L", "Нереализованный результат"), report.unrealized],
          [tr("Net asset value", "Стоимость портфеля"), report.netAssetValue],
        ] as const).map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{amount(value)}</dd></div>)}
      </dl>
      {report.missingMarks > 0 && <p>{tr("Same-date valuations are missing for", "Нет оценок на дату отчёта для")}
        {" "}{report.missingMarks} {tr("open positions.", "открытых позиций.")}</p>}
      {performance?.status === "ready" &&
        <div className="veto-portfolio-ledger__controls">
          <button type="button" disabled={draftDirty} onClick={openPerformance}>{tr("Analyze ledger returns", "Рассчитать доходность по журналу")}</button>
          <small>{tr("Save the ledger on this device if you want to reopen it after leaving.",
            "Сохраните журнал на устройстве, если хотите открыть его снова после перехода.")}</small>
        </div>}
      {performance?.status === "missing-cash-flow-valuation" &&
        <p>{tr("To calculate returns, enter same-date valuations for all open positions on",
          "Для расчёта доходности внесите оценки всех открытых позиций на дату денежного потока")}{" "}
          <time dateTime={performance.date}>{performance.date}</time>.</p>}
      {performance?.status === "unsupported-valuation" &&
        <p>{tr("Review the valuation and cash flow on", "Проверьте оценку и денежный поток за")}{" "}
          <time dateTime={performance.date}>{performance.date}</time>.</p>}
      {performance?.status === "insufficient-valuations" &&
        <p>{tr("Ledger returns require closing valuations on at least two dates.",
          "Для расчёта доходности нужны итоговые оценки минимум на две даты.")}</p>}
      <h3>{tr("Open positions", "Открытые позиции")}</h3>
      {report.positions.length ? <ul className="veto-portfolio-ledger__positions">
        {report.positions.map(position => {
          const listing = listingById.get(position.id)!;
          return <li key={position.id}>
            <div>
              <Link to="/asset/$symbol" params={{ symbol: listing.symbol }}>{listing.symbol}</Link>
              <small>{listing.venue} · {listing.currency}</small>
              {isPortfolioScenarioSymbol(listing.symbol) && <Link to="/portfolio-scenarios" search={{symbol:listing.symbol}}>
                {tr("What-If · ticker only", "Сценарий · только тикер")}
              </Link>}
            </div>
            <dl>
              <div><dt>{tr("Quantity", "Количество")}</dt><dd>{units.format(position.quantity)}</dd></div>
              <div><dt>{tr("Cost basis", "Себестоимость")}</dt><dd>{amount(position.costBasis)}</dd></div>
              <div><dt>{tr("Market value", "Оценка")}</dt><dd>{amount(position.marketValue)}</dd></div>
              <div><dt>{tr("Mark date", "Дата оценки")}</dt><dd>{position.markDate ?? "—"}</dd></div>
            </dl>
          </li>;
        })}
      </ul> : <p>{tr("No open positions.", "Открытых позиций нет.")}</p>}
      <details>
        <summary>{tr("Transaction history", "История операций")} · {report.journal.length}</summary>
        <ol className="veto-portfolio-ledger__history">
          {report.journal.slice(-25).reverse().map(entry => <li key={entry.row}>
            <time dateTime={entry.date}>{entry.date}</time>
            <span>{eventNames[entry.action][ru ? 1 : 0]}{entry.instrument ? " · " + listingById.get(entry.instrument)?.symbol : ""}</span>
            <strong>{amount(entry.cashChange)}</strong>
            <small>{tr("Cash after", "Остаток после")} {amount(entry.cashAfter)}</small>
          </li>)}
        </ol>
        {report.journal.length > 25 && <small>{tr("The latest 25 events are shown. The CSV contains all events.",
          "Показаны последние 25 операций. В CSV доступны все строки.")}</small>}
      </details>
    </section>}
  </main>;
}
