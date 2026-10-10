import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Activity, ArrowRight, Beaker, BookOpen, CheckCircle2, CircleDot,
  Database, Download, FileUp, FlaskConical, GitBranch, LockKeyhole,
  Play, ShieldAlert, ShieldCheck, Waves, XCircle,
} from "lucide-react";
import { useEffect, useMemo, useState, type ChangeEvent } from "react";
import {
  evaluateArena, parseCandleCsv, syntheticCandles,
  type ArenaReport, type Candle, type DatasetKind, type StrategyResult,
} from "@/lib/alpha-factory";
import { importFrontierScientificCycle, type ImportedQuestion } from "@/lib/alpha-factory-frontier-bridge";
import { acceptBrowserMarketSnapshot } from "@/lib/alpha-factory-market-client";
import { evaluateParameterGrid, type GridEvolution } from "@/lib/alpha-factory-evolution";
import { VETO_EVIDENCE_CATALOG_BASELINE, evidenceShares } from "@/lib/alpha-factory-evidence-catalog";
import { VETO_EMPIRICAL_A001, a001CoverageChart, a001ReasonShares } from "@/lib/alpha-factory-empirical-a001";
import { VETO_EMPIRICAL_A002, a002Buckets } from "@/lib/alpha-factory-empirical-a002";
import { VETO_EMPIRICAL_A003, a003ScoreBars } from "@/lib/alpha-factory-empirical-a003";
import { VETO_EMPIRICAL_A004, a004ForecastStatusBars, a004PostHocStabilityBars } from "@/lib/alpha-factory-empirical-a004";
import { VETO_PROSPECTIVE_P001, p001ScientificStages, p001CounterfactualBars } from "@/lib/alpha-factory-prospective-p001";
import { VETO_PROSPECTIVE_P002, p002ScheduleMarkers, p002ScientificGates, p002ActualVsBaselineBars } from "@/lib/alpha-factory-prospective-p002";
import { VETO_TRAINING_PROVENANCE_A005, a005LineageStages, a005TimeIntegrityGates } from "@/lib/alpha-factory-training-provenance-a005";
import {
  registerReferenceForecast, reconcileObservedMarket, parseLocalJournal,
  type ProspectiveReference,
} from "@/lib/alpha-factory-prospective";
import { useI18n } from "@/lib/i18n";
import "@/alpha-factory.css";

export const Route = createFileRoute("/_shell/alpha-factory")({
  head: () => ({
    meta: [
      { title: "Alpha Factory — VETO Experimental Research" },
      { name: "description", content: "Offline strategy research arena with honest validation, sealed holdout and zero live-trading authority." },
    ],
  }),
  component: AlphaFactoryPage,
});

function Graph({ result }: { result: StrategyResult }) {
  const values = result.equity;
  const minimum = Math.min(...values);
  const maximum = Math.max(...values);
  const spread = Math.max(0.001, maximum - minimum);
  const points = values.map((v, i) => {
    const x = i * 300 / Math.max(1, values.length - 1);
    const y = 84 - (v - minimum) * 64 / spread;
    return x.toFixed(1) + "," + y.toFixed(1);
  }).join(" ");
  return (
    <svg viewBox="0 0 300 100" preserveAspectRatio="none" aria-label="Hypothetical validation equity curve" className="h-20 w-full">
      <line x1="0" y1="84" x2="300" y2="84" stroke="currentColor" strokeOpacity=".14" />
      <polyline points={points} fill="none" stroke={result.validationReturnPct >= 0 ? "#e8685c" : "#a5abb4"} strokeWidth="1.8" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function Metric({ eyebrow, value, note }: { eyebrow: string; value: string; note?: string }) {
  return <div className="alpha-metric">
    <div className="alpha-overline">{eyebrow}</div>
    <div className="mt-4 text-2xl font-semibold tracking-[-.04em] text-[#eef0f2] sm:text-3xl">{value}</div>
    {note ? <div className="mt-2 text-[11px] leading-5 text-[#7d8793]">{note}</div> : null}
  </div>;
}
function percent(x: number) {
  return (x > 0 ? "+" : "") + x.toFixed(2) + "%";
}
function StrategyCard({ result, ru }: { result: StrategyResult; ru: boolean }) {
  const correlation = result.meanAbsolutePeerCorrelation;
  return (
    <article className="alpha-strategy group">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="alpha-overline">{result.spec.family.replaceAll("_", " / ")}</div>
          <h3 className="mt-2 font-mono text-base font-semibold tracking-tight text-[#f2f3f5]">{result.spec.id}</h3>
        </div>
        <span className="alpha-status">{result.state === "RESEARCH_ONLY" ? (ru ? "ИССЛЕДОВАНИЕ" : "RESEARCH") : (ru ? "МАЛО ДАННЫХ" : "LOW SAMPLE")}</span>
      </div>
      <div className="mt-5 flex items-end justify-between gap-3">
        <div>
          <p className="text-[10px] uppercase tracking-[.12em] text-[#87909b]">{ru ? "Доходность валидации" : "Validation return"}</p>
          <div className={"mt-1 text-3xl font-semibold tracking-[-.05em] " + (result.validationReturnPct >= 0 ? "text-[#ef8b7c]" : "text-[#d2d5d9]")}>
            {percent(result.validationReturnPct)}
          </div>
        </div>
        <div className="min-w-0 flex-1 max-w-[150px] opacity-80 group-hover:opacity-100"><Graph result={result} /></div>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-3 border-t border-white/[.08] pt-4">
        <div><p className="alpha-overline">{ru ? "Просадка" : "Drawdown"}</p><p className="mt-1 font-mono text-sm">{result.maxDrawdownPct.toFixed(2)}%</p></div>
        <div><p className="alpha-overline">{ru ? "Входы" : "Entries"}</p><p className="mt-1 font-mono text-sm">{result.entries}</p></div>
        <div><p className="alpha-overline">{ru ? "|Корр.|" : "Abs. corr."}</p><p className="mt-1 font-mono text-sm">{correlation === null ? "—" : correlation.toFixed(2)}</p></div>
      </div>
      {correlation !== null && correlation > 0.8 ? (
        <p className="mt-3 flex items-center gap-2 text-[11px] text-[#e4b686]"><ShieldAlert className="size-3.5 shrink-0" />{ru ? "Сильная зависимость от других моделей" : "High dependence on other models"}</p>
      ) : null}
    </article>
  );
}

const LOCAL_JOURNAL_KEY = "veto-alpha-factory-prospective-reference-v0.4";
function readLocalJournal(): ProspectiveReference[] {
  const raw = window.localStorage.getItem(LOCAL_JOURNAL_KEY);
  return raw ? parseLocalJournal(JSON.parse(raw) as unknown) : [];
}
function writeLocalJournal(journal: readonly ProspectiveReference[]) {
  window.localStorage.setItem(LOCAL_JOURNAL_KEY, JSON.stringify(parseLocalJournal(journal)));
}

function AlphaFactoryPage() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const [bars, setBars] = useState<Candle[]>([]);
  const [source, setSource] = useState<DatasetKind | null>(null);
  const [fileLabel, setFileLabel] = useState<string>("");
  const [marketObserved, setMarketObserved] = useState<string>("");
  const [marketLatestClose, setMarketLatestClose] = useState<string>("");
  const [hash, setHash] = useState<string>("");
  const [bps, setBps] = useState(9);
  const [report, setReport] = useState<ArenaReport | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [frontier, setFrontier] = useState<ImportedQuestion | null>(null);
  const [frontierError, setFrontierError] = useState("");
  const [evolution, setEvolution] = useState<GridEvolution | null>(null);
  const [researchJournal, setResearchJournal] = useState<ProspectiveReference[]>([]);
  const [journalError, setJournalError] = useState("");
  useEffect(() => {
    try { setResearchJournal(readLocalJournal()); }
    catch (error) {
      setJournalError(error instanceof Error ? error.message : String(error));
    }
  }, []);
  const selected = useMemo(() => report ? [...report.strategies].sort((a, b) => b.validationReturnPct - a.validationReturnPct) : [], [report]);

  async function onPublicSample() {
    setBusy(true);
    setReport(null);
    setEvolution(null);
    setError("");
    setBars([]);
    setSource(null);
    setHash("");
    setMarketObserved("");
    setMarketLatestClose("");
    try {
      // Same-origin, read-only public research endpoint; no credentials or
      // exchange account, and never a trading, signal or capital API.
      const response = await fetch("/api/alpha-factory/market-snapshot", {
        method: "GET",
        headers: { Accept: "application/json" },
        cache: "no-store",
        signal: AbortSignal.timeout(20_000),
      });
      const body: unknown = await response.json();
      if (!response.ok) {
        const code = body && typeof body === "object" && "code" in body ? String(body.code) : "PUBLIC_SOURCE_UNAVAILABLE";
        throw new Error((ru ? "Биржевые данные сейчас недоступны: " : "Public market data unavailable: ") + code);
      }
      const snapshot = await acceptBrowserMarketSnapshot(body, async (data) => {
        const digest = await crypto.subtle.digest("SHA-256", new Uint8Array(data));
        return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
      });
      const result = evaluateArena(snapshot.candles, snapshot.source, bps);
      setBars(snapshot.candles);
      setHash(snapshot.datasetSha256);
      setFileLabel("KRAKEN XBT/USD · SPOT · 1H · PUBLIC CLOSED CANDLES");
      setSource(snapshot.source);
      setMarketObserved(snapshot.observedAt);
      setMarketLatestClose(snapshot.latestClosedAt);
      setReport(result);
      // Strictly settle old, previously locked observations only using
      // later real CLOSED bars. The local ledger cannot trigger an order.
      try {
        const older = readLocalJournal();
        const updated = reconcileObservedMarket(older, snapshot.candles, snapshot.observedAt);
        writeLocalJournal(updated);
        setResearchJournal(updated);
        setJournalError("");
      } catch (journalExc) {
        setJournalError(journalExc instanceof Error ? journalExc.message : String(journalExc));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function onUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setBusy(true);
    setReport(null);
    setError("");
    setBars([]);
    setSource(null);
    setMarketObserved("");
    setMarketLatestClose("");
    try {
      if (file.size > 3_000_000) throw new Error(ru ? "Максимальный размер файла — 3 МБ." : "Maximum file size is 3 MB.");
      const text = await file.text();
      const parsed = parseCandleCsv(text);
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
      const fingerprint = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
      setBars(parsed);
      setHash(fingerprint);
      setSource("USER_CSV");
      setFileLabel(file.name);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function importScientificCycle(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setFrontier(null);
    setFrontierError("");
    try {
      if (file.size > 120_000) throw new Error(ru ? "Лимит научного отчёта 120 КБ." : "120 KB research artifact limit.");
      const json: unknown = JSON.parse(await file.text());
      setFrontier(importFrontierScientificCycle(json));
    } catch (exc) {
      setFrontierError(exc instanceof Error ? exc.message : String(exc));
    }
  }

  function demo() {
    setEvolution(null);
    setMarketObserved("");
    setMarketLatestClose("");
    setBars(syntheticCandles());
    setHash("SYNTHETIC-DEMO-NOT-A-MARKET-DATASET");
    setSource("DEMO_SYNTHETIC");
    setFileLabel("SYNTHETIC HOURLY EXAMPLE · GENERATED LOCALLY");
    setReport(null);
    setError("");
  }

  function run() {
    if (!source) return;
    setEvolution(null);
    setError("");
    try {
      setReport(evaluateArena(bars, source, bps));
    } catch (err) {
      setReport(null);
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  function runEvolution() {
    if (!source || !bars.length) return;
    setError("");
    setEvolution(null);
    try {
      setEvolution(evaluateParameterGrid(bars, bps));
    } catch (exc) {
      setError(exc instanceof Error ? exc.message : String(exc));
    }
  }

  function lockFutureReference() {
    if (source !== "KRAKEN_PUBLIC_SPOT_XBTUSD_1H" || !marketObserved ||
        !evolution?.shortlisted.length) {
      setJournalError(ru ? "Сначала загрузите реальные данные и выполните отбор моделей." : "First load real market data and screen candidates.");
      return;
    }
    try {
      // Browser wall clock is used for issuance, never backdated to
      // historical observation time. Post-hoc target candles fail closed.
      const issuedAt = new Date().toISOString();
      const next = registerReferenceForecast(
        readLocalJournal(), bars, evolution.shortlisted[0]!.spec, hash, issuedAt, bps,
      );
      writeLocalJournal(next);
      setResearchJournal(next);
      setJournalError("");
    } catch (exc) {
      setJournalError(exc instanceof Error ? exc.message : String(exc));
    }
  }

  function exportJournal() {
    try {
      const items = readLocalJournal();
      const content = {
        warning: "USER-EDITABLE BROWSER JOURNAL. NOT AN AUDITED TRACK RECORD, PAPER BROKER OR LIVE PNL.",
        authority: "RESEARCH_ONLY",
        exportedAt: new Date().toISOString(),
        records: items,
      };
      const url = URL.createObjectURL(new Blob([JSON.stringify(content, null, 2)], { type: "application/json" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = "veto-alpha-factory-local-reference-journal.json";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (exc) {
      setJournalError(exc instanceof Error ? exc.message : String(exc));
    }
  }

  function download() {
    if (!report || !source) return;
    const payload = {
      ...report,
      datasetFingerprintSha256: hash,
      filename: fileLabel,
      exportedAt: new Date().toISOString(),
      promotionAuthority: "NONE",
      researchBridge: "MANUAL_UNVERIFIED_INTAKE_ONLY",
      developmentSelectedEvolution: evolution ?? null,
      evolutionScientificStatus: "EXPLORATORY_GRID_SEARCH_NOT_CONFIRMED_ALPHA",
      prospectiveJournalNotIncluded: "Exported separately, user-editable browser records",
      marketObservedAt: marketObserved || null,
      latestClosedAt: marketLatestClose || null,
      exchangeExecution: "DISABLED",
    };
    const href = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }));
    const anchor = document.createElement("a");
    anchor.href = href;
    anchor.download = "veto-alpha-factory-experiment.json";
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(href), 1000);
  }

  return (
    <div className="alpha-root">
      <div className="alpha-grid" aria-hidden="true" />
      <div className="relative z-10 mx-auto max-w-[1600px] px-4 pb-16 pt-7 sm:px-7 lg:px-10 lg:pt-10">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[.09] pb-6">
          <div className="flex items-center gap-3">
            <div className="alpha-logo"><Beaker className="size-5" /></div>
            <div><p className="text-[13px] font-bold tracking-[.16em] text-white">VETO <span className="text-[#ed6b59]">/</span> ALPHA FACTORY</p><p className="mt-1 font-mono text-[9px] uppercase tracking-[.2em] text-[#818d9b]">MARGARYAN LABS · EXPERIMENTAL DIVISION</p></div>
          </div>
          <div className="flex items-center gap-2 rounded-lg border border-[#e46a54]/25 bg-[#dc5f4f]/[.055] px-3 py-2 font-mono text-[10px] font-semibold tracking-wider text-[#f29c8e]">
            <LockKeyhole className="size-3.5" /> {ru ? "ТОРГОВЛЯ ЗАБЛОКИРОВАНА" : "TRADING DISABLED"}
          </div>
        </header>

        <section className="alpha-hero">
          <div className="relative z-10">
            <p className="alpha-overline !text-[#f18b79]">PROJECT 001 / AUTONOMOUS FINANCIAL EXPERIMENTATION</p>
            <h1 className="alpha-title">{ru ? "Фабрика" : "The Alpha"}<br/><span>{ru ? "стратегий." : "Factory."}</span></h1>
            <p className="mt-5 max-w-2xl text-sm leading-7 text-[#a0a9b5] sm:text-base">{ru
              ? "Научная гипотеза — ещё не торговая стратегия. Стратегия — ещё не доказательство прибыли. Здесь мы проверяем фиксированные идеи на данных, учитываем издержки и оставляем капитал за пределами эксперимента."
              : "A hypothesis is not a strategy. A strategy is not proof of profit. Test fixed ideas against data, include trading friction, and keep real capital outside the laboratory."}</p>
            <div className="mt-7 flex flex-wrap gap-2">
              <span className="alpha-chip"><ShieldCheck className="size-3.5" /> {ru ? "Без API-ключей" : "No API keys"}</span>
              <span className="alpha-chip"><Database className="size-3.5" /> {ru ? "Вычисления в браузере" : "Local computation"}</span>
              <span className="alpha-chip"><GitBranch className="size-3.5" /> {ru ? "20% данных не используются" : "20% sealed holdout"}</span>
            </div>
          </div>
          <div className="alpha-orbit" aria-hidden="true"><div className="alpha-orbit__outer" /><div className="alpha-orbit__middle" /><div className="alpha-orbit__core"><Activity className="size-14" strokeWidth={1} /></div><span className="alpha-orbit__a">RESEARCH</span><span className="alpha-orbit__b">TEST</span><span className="alpha-orbit__c">VETO</span></div>
        </section>

        <section className="grid gap-3 md:grid-cols-4" aria-label={ru ? "Состояние лаборатории" : "Laboratory state"}>
          <Metric eyebrow={ru ? "Модели в протоколе" : "Prespecified models"} value="09" note={ru ? "3 семейства · параметры фиксированы" : "3 families · locked parameters"} />
          <Metric eyebrow={ru ? "Подтверждённая доходность" : "Verified live alpha"} value="—" note={ru ? "Не заявлена, подтверждений нет" : "No verified claim"} />
          <Metric eyebrow={ru ? "Реальный капитал" : "Capital at risk"} value="$0" note={ru ? "Ордеров и подключения к бирже нет" : "No trading or broker access"} />
          <Metric eyebrow={ru ? "Режим" : "Operational mode"} value="RESEARCH" note={ru ? "Исторические данные · без исполнения" : "Historical offline backtests only"} />
        </section>

        <section className="mt-8 grid gap-4 xl:grid-cols-[minmax(0,1fr)_345px]">
          <div className="alpha-panel">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div><p className="alpha-overline">01 / REAL MARKET DATA + LOCAL RESEARCH</p><h2 className="mt-2 text-2xl font-semibold tracking-tight">{ru ? "Реальные данные или свой CSV" : "Public market data or your CSV"}</h2><p className="mt-2 max-w-xl text-xs leading-6 text-[#919aa6]">{ru ? "Получите публичные часовые свечи BTC/USD с Kraken в один клик или загрузите свой CSV. Загруженный CSV остаётся в браузере; исторические результаты не доказывают преимущество." : "One-click public Kraken BTC/USD hourly candles or local CSV upload. Your CSV stays in your browser; historical results do not establish an edge."}</p></div>
              <label className="alpha-upload"><FileUp className="size-4" /> {busy ? "…" : (ru ? "Выбрать CSV" : "Upload CSV")}<input type="file" accept=".csv,text/csv" onChange={(e) => void onUpload(e)} disabled={busy} className="sr-only" /></label>
            </div>
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e16d59]/25 bg-[#e16d59]/[.055] px-4 py-4">
              <div>
                <p className="font-mono text-xs font-semibold text-[#edf0f3]">KRAKEN / XBT-USD / SPOT / 1H</p>
                <p className="mt-1 text-[11px] leading-5 text-[#9aa4af]">{ru ? "Реальные публичные свечи с биржи. Последняя формирующаяся свеча исключена." : "Observed public exchange candles. The unfinished last candle is excluded."}</p>
              </div>
              <button type="button" onClick={() => void onPublicSample()} disabled={busy}
                className="alpha-primary"><Database className="size-4" />{busy ? (ru ? "Проверяем…" : "Loading…") : (ru ? "Загрузить реальные данные" : "Load observed market data")}<ArrowRight className="size-4" /></button>
            </div>
            {marketObserved ? <div className="mt-3 rounded-lg border border-white/[.09] bg-[#070a0e] p-3 text-[11px] leading-6 text-[#acb5bd]">
              <p><span className="text-[#e9ab9e]">{ru ? "ИСТОЧНИК ПРОВЕРЕН НА ФОРМАТ И ВРЕМЯ" : "SOURCE FORMAT / TIME CHECKS PASSED"}</span> · Kraken public spot OHLC</p>
              <p>{ru ? "Получено (UTC): " : "Observed (UTC): "}{marketObserved} · {ru ? "Последнее закрытие: " : "Last closed at: "}{marketLatestClose}</p>
              <p className="break-all font-mono text-[#7e8995]">SHA-256: {hash}</p>
              <p className="mt-1 text-[#8d98a6]">{ru ? "Обратное тестирование, НЕ текущий сигнал и НЕ paper trading." : "Historical backtest, NOT a current trade signal or paper-trading result."}</p>
            </div> : null}
            <div className="mt-5 rounded-lg border border-dashed border-white/[.13] bg-[#070a0e] p-4">
              <p className="font-mono text-[11px] text-[#9ca8b4]">timestamp,open,high,low,close,volume</p>
              <p className="mt-1 font-mono text-[11px] text-[#6f7c88]">2025-01-01T00:00:00Z,100,102,99,101,456.7</p>
            </div>
            <div className="mt-5 flex flex-wrap items-end justify-between gap-4">
              <button type="button" onClick={demo} className="alpha-secondary"><FlaskConical className="size-4" />{ru ? "Синтетический пример" : "Run synthetic demo data"}</button>
              <label className="block">
                <span className="alpha-overline">{ru ? "Издержки / оборот (bps)" : "Cost per turnover (bps)"}</span>
                <input aria-label={ru ? "Издержки в базисных пунктах" : "Trading costs in basis points"} type="number" min="0" max="500" step="0.5" value={bps} onChange={(e) => { setBps(Number(e.target.value)); setReport(null); setEvolution(null); }} className="mt-2 block w-32 rounded-lg border border-white/[.13] bg-[#06080b] p-2.5 font-mono text-sm text-[#f5f5f5] outline-none focus:border-[#e87060]" />
              </label>
            </div>
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/[.09] pt-5">
              <div className="min-w-0">
                <p className="truncate font-mono text-[11px] text-[#d7dce1]">{source ? fileLabel : (ru ? "Нет набора данных" : "No dataset loaded")}</p>
                <p className="mt-1 text-[11px] text-[#788492]">{source ? bars.length + (ru ? " свечей · " : " candles · ") + (source === "DEMO_SYNTHETIC" ? (ru ? "СИНТЕТИКА" : "SYNTHETIC") : source === "KRAKEN_PUBLIC_SPOT_XBTUSD_1H" ? "KRAKEN PUBLIC SPOT" : "USER CSV") : (ru ? "Выберите CSV или демонстрацию" : "Upload a CSV or load the demo")}</p>
              </div>
              <button type="button" onClick={run} disabled={!source || busy} className="alpha-primary"><Play className="size-4 fill-current" />{ru ? "Запустить исследование" : "Run experiment"} <ArrowRight className="size-4" /></button>
            </div>
            {error ? <p role="alert" className="mt-4 flex items-center gap-2 text-sm text-[#f48e83]"><XCircle className="size-4" />{error}</p> : null}
            {source === "DEMO_SYNTHETIC" ? <p className="mt-4 text-xs text-[#e1aa83]">{ru ? "ВНИМАНИЕ: демонстрационные данные полностью вымышлены. Результаты не относятся к рынку." : "WARNING: simulated prices are fictional. Results are NOT evidence of market performance."}</p> : null}
          </div>

          <div className="alpha-panel">
            <p className="alpha-overline">02 / RESEARCH → CAPITAL</p>
            <h2 className="mt-2 text-xl font-semibold">{ru ? "Разделение полномочий" : "Authority boundaries"}</h2>
            <div className="mt-6 space-y-4">
              <div className="alpha-stage"><CircleDot className="size-4 text-[#f08b77]" /><div><p>{ru ? "Financial Frontier" : "Financial Frontier"}</p><small>{ru ? "Научные гипотезы · отдельная лаборатория" : "Scientific hypotheses · separate laboratory"}</small></div><span>01</span></div>
              <div className="alpha-stage"><Beaker className="size-4 text-[#f08b77]" /><div><p>Alpha Factory</p><small>{ru ? "Здесь: фиксированные модели и OOS" : "Here: fixed candidates and OOS checks"}</small></div><span>02</span></div>
              <div className="alpha-stage"><LockKeyhole className="size-4 text-[#86909d]" /><div><p>VETO Governance</p><small>{ru ? "Автоматическая передача выключена" : "No automatic promotion"}</small></div><span>03</span></div>
              <div className="alpha-stage"><ShieldAlert className="size-4 text-[#86909d]" /><div><p>VETO Execution</p><small>{ru ? "Недоступно из экспериментальной лаборатории" : "Impossible from this lab"}</small></div><span>04</span></div>
            </div>
            <Link to="/frontier" className="alpha-secondary mt-6 inline-flex w-full justify-center"><BookOpen className="size-4" />{ru ? "Открыть Financial Frontier" : "Visit Financial Frontier"}<ArrowRight className="size-3.5" /></Link>
          </div>
        </section>

        <section className="alpha-panel mt-7">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-2xl">
              <p className="alpha-overline">02 / FINANCIAL FRONTIER INTAKE · PROPOSED BRIDGE</p>
              <h2 className="mt-2 text-2xl font-semibold">{ru ? "Приём научных гипотез" : "Scientific hypothesis intake"}</h2>
              <p className="mt-2 text-xs leading-6 text-[#9aa4b0]">
                {ru ? "Импортируйте научный cycle JSON из Financial Frontier Lab. Мы читаем только предложенный исследовательский вопрос — без исполнения чужого кода, автоматического создания стратегии и допуска к деньгам."
                    : "Import a Financial Frontier Lab cycle JSON. This only reads the proposed scientific question: no foreign code execution, automatic trading models, or capital authority."}
              </p>
            </div>
            <label className="alpha-upload"><FileUp className="size-4" />{ru ? "Импортировать научный JSON" : "Import scientific JSON"}<input type="file" accept=".json,application/json" onChange={(e) => void importScientificCycle(e)} className="sr-only" /></label>
          </div>
          {frontier ? (
            <div className="mt-5 grid gap-4 rounded-xl border border-[#e16d59]/25 bg-[#e16d59]/[.055] p-4 md:grid-cols-[1fr_220px] md:p-5">
              <div className="min-w-0">
                <div className="alpha-overline !text-[#e9a197]">{ru ? "ЛОКАЛЬНЫЙ НЕПРОВЕРЕННЫЙ ИМПОРТ" : "UNVERIFIED LOCAL IMPORT"}</div>
                <h3 className="mt-3 text-lg font-semibold text-[#edf0f3]">{frontier.researchQuestion}</h3>
                <p className="mt-3 text-xs leading-6 text-[#a1a9b3]">{ru ? "Требуемое подтверждение: " : "Required evidence: "}{frontier.requiredEvidence}</p>
                <p className="mt-2 text-xs leading-6 text-[#a1a9b3]">{ru ? "Условие опровержения: " : "Falsification: "}{frontier.falsification}</p>
                <p className="mt-3 break-all font-mono text-[10px] text-[#8692a0]">CYCLE: {frontier.parentCycle}</p>
              </div>
              <div className="rounded-xl border border-white/[.08] bg-black/20 p-4">
                <p className="alpha-overline">{ru ? "Допуск к исполнению" : "Trading authority"}</p>
                <div className="mt-3 font-mono text-xl font-bold text-[#f09c8c]">NONE</div>
                <p className="mt-3 text-[11px] leading-5 text-[#8b97a5]">{ru ? "Проверка источника и научный рецензент необходимы. Это не автоматически одобренный эксперимент." : "Source verification and scientific review required. Not an approved experiment."}</p>
              </div>
            </div>
          ) : <div className="mt-5 rounded-xl border border-dashed border-white/[.11] p-5 text-xs text-[#8994a2]">{ru ? "Научный артефакт ещё не загружен. Прямая синхронизация с лабораторией пока не включена." : "No cycle artifact imported. Automatic synchronization is not yet connected."}</div>}
          {frontierError ? <p role="alert" className="mt-3 text-xs text-[#f18e83]">{frontierError}</p> : null}
        </section>

        <section className="mt-8">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div><p className="alpha-overline">03 / STRATEGY ARENA</p><h2 className="mt-2 text-3xl font-semibold tracking-[-.05em]">{ru ? "Испытательный полигон" : "Experimental arena"}</h2><p className="mt-2 max-w-3xl text-xs leading-6 text-[#8895a3]">{ru ? "60% — разработка; следующие 20% — сравнение; последние 20% запечатаны. Доходность на валидации не является гарантией будущей прибыли." : "60% development, 20% validation, final 20% sealed. Validation returns do not establish future profitability."}</p></div>
            {report ? <button type="button" onClick={download} className="alpha-secondary"><Download className="size-4" />{ru ? "Экспортировать evidence JSON" : "Export evidence JSON"}</button> : null}
          </div>

          {!report ? (
            <div className="alpha-empty"><Waves className="mx-auto size-11 text-[#e77a68]" strokeWidth={1.1} /><h3 className="mt-5 text-xl font-semibold">{ru ? "Ожидание реальных экспериментов" : "Waiting for an experiment"}</h3><p className="mx-auto mt-2 max-w-lg text-xs leading-6 text-[#8793a0]">{ru ? "Показатели не придуманы. Загрузите временной ряд или запустите явно обозначенную синтетическую демонстрацию." : "No fabricated performance. Load a real chronological dataset, or run a clearly marked synthetic demo."}</p></div>
          ) : (
            <>
              <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Metric eyebrow={ru ? "Свечей в проверке" : "Validation bars"} value={String(report.validationBars)} note={ru ? "Не независимые сделки" : "Not independent trades"} />
                <Metric eyebrow={ru ? "Запечатано" : "Sealed holdout"} value={String(report.sealedHoldoutBars)} note={ru ? "Не использовано в расчёте" : "Never scored or optimized"} />
                <Metric eyebrow={ru ? "Результатов" : "Candidate reports"} value={String(report.strategies.length).padStart(2, "0")} note={ru ? "Заранее фиксированные модели" : "Prespecified candidates"} />
                <Metric eyebrow={ru ? "Бенчмарк Buy & Hold" : "Buy & hold benchmark"} value={percent(report.strategies[0]!.benchmarkReturnPct)} note={ru ? "Тот же период валидации" : "Same validation window"} />
              </div>
              {report.source === "DEMO_SYNTHETIC" ? <div className="alpha-alert mb-4"><ShieldAlert className="size-4 shrink-0" />{ru ? "РЕЗУЛЬТАТЫ СИНТЕТИЧЕСКИЕ — не доказательство работы на финансовом рынке." : "SYNTHETIC RESULTS — NOT actual market performance."}</div> : null}
              {report.validationBars < 100 ? <div className="alpha-alert mb-4">{ru ? "Недостаточная длина валидационного окна. Все модели остаются INSUFFICIENT_SAMPLE." : "Insufficient validation length. All models remain INSUFFICIENT_SAMPLE."}</div> : null}
              <div className="mb-4 flex items-center gap-2 text-xs text-[#8994a1]"><CheckCircle2 className="size-4 text-[#d57e70]" />{ru ? "Сортировка по доходности — не рейтинг для допуска капитала" : "Sorted by return — NOT a capital eligibility ranking"}</div>
              <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">{selected.map((row) => <StrategyCard key={row.spec.id} result={row} ru={ru} />)}</div>
              <div className="mt-4 rounded-xl border border-white/[.10] bg-[#0c1015] p-5 text-xs leading-6 text-[#929ca9]">
                <p className="font-semibold text-[#e6e8ec]">{ru ? "Ограничения эксперимента" : "Experiment limitations"}</p>
                <p className="mt-2">{ru ? "Вычисляется гипотетическая доходность с задержкой сигнала на один бар и издержками за изменение позиции. Нет симуляции стакана, объёма исполнения, funding, стоимости заимствований, очереди ордеров, статистической значимости и учёта множественных гипотез. Открытие запечатанного holdout или повторный выбор параметров требует отдельного научного протокола. Выбор модели по этому экрану не даёт допуска к реальной торговле." : "Hypothetical one-bar-lag returns with cost per position change. No order book fills, capacity, funding, borrow fees, queue priority, statistical significance or multiple-testing correction. Sealed holdout and parameter changes require a separate scientific protocol. No result grants live-trading authority."}</p>
              </div>
            </>
          )}
        </section>

        <section className="alpha-panel mt-8" aria-label="Strategy Evolution Engine">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-3xl">
              <p className="alpha-overline !text-[#e98a79]">04 / STRATEGY EVOLUTION · DEVELOPMENT GRID</p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight">{ru ? "Исследовательский отбор 156 моделей" : "156-model research screening"}</h2>
              <p className="mt-3 text-xs leading-6 text-[#9aa3b0]">{ru
                ? "Не «156 найденных альф», а 156 заранее определённых комбинаций параметров. Выбираем максимум шесть только на первых 60% истории; затем показываем их следующие 20%. Последние 20% остаются полностью закрытыми. Рейтинг не является статистическим доказательством."
                : "Not 156 discovered edges: 156 predeclared parameter combinations. Screen at most six on the first 60% only, then describe their next 20%. Final 20% is never scored. This ranking is not statistical proof."}</p>
            </div>
            <button type="button" onClick={runEvolution} disabled={!source || busy}
              className="alpha-primary"><Beaker className="size-4" />{ru ? "Исследовать 156 моделей" : "Screen 156 models"}<ArrowRight className="size-4" /></button>
          </div>
          {evolution ? (
            <div className="mt-6">
              <div className="grid gap-3 sm:grid-cols-3">
                <Metric eyebrow={ru ? "Задано вариантов" : "Predeclared variants"} value={String(evolution.candidateCount)}
                  note={ru ? "Не научные открытия" : "Not independent discoveries"} />
                <Metric eyebrow={ru ? "Прошли развитие" : "Development eligibility"} value={String(evolution.eligibleDevelopmentCount)}
                  note={ru ? "Эвристика, без p-value" : "Heuristic, no p-value"} />
                <Metric eyebrow={ru ? "Выбрано на валидацию" : "Locked shortlist"} value={String(evolution.selectedCount)}
                  note={ru ? "До изучения validation" : "Chosen before validation"} />
              </div>
              <div className="mt-5 grid gap-3 lg:grid-cols-2 2xl:grid-cols-3">
                {evolution.shortlisted.map((row, index) => (
                  <div className="alpha-strategy" key={row.spec.id}>
                    <p className="alpha-overline">#{String(index + 1).padStart(2, "0")} / {row.spec.family}</p>
                    <h3 className="mt-2 font-mono text-sm font-semibold text-[#e6e8ed]">{row.spec.id}</h3>
                    <div className="mt-4 grid grid-cols-2 gap-4 border-t border-white/[.08] pt-4">
                      <div><p className="alpha-overline">{ru ? "Развитие" : "Development"}</p><p className="mt-1 font-mono text-xl">{percent(row.developmentReturnPct)}</p></div>
                      <div><p className="alpha-overline">{ru ? "Валидация" : "Validation"}</p><p className="mt-1 font-mono text-xl text-[#f19a8b]">{percent(row.validationReturnPct)}</p></div>
                    </div>
                    <p className="mt-3 text-[11px] leading-5 text-[#919daa]">
                      {ru ? "Просадка валидации: " : "Validation DD: "}{row.validationDrawdownPct.toFixed(2)}%
                      {" · "}{ru ? "Входов: " : "Entries: "}{row.validationEntries}
                    </p>
                    {row.developmentPositiveValidationNegative ? <p className="mt-3 text-[11px] text-[#f0a28e]">{ru ? "⚠ Положительный результат развития не сохранился на валидации" : "⚠ Positive development did not carry into validation"}</p> : null}
                  </div>
                ))}
              </div>
              {evolution.shortlisted.length === 0 ? <p className="mt-4 text-sm text-[#c1a4a0]">{ru ? "Не удалось выбрать ни одну пригодную для исследовательского списка модель." : "No candidate met the minimum research screening rules."}</p> : null}
              <div className="mt-5 rounded-xl border border-white/[.10] bg-[#090c10] p-4 text-xs leading-6 text-[#9aa3ae]">
                <p className="font-semibold text-[#e4e8ec]">{ru ? "Научная честность" : "Scientific controls"}</p>
                {ru
                  ? "Подбор на истории вызывает смещение отбора. Варианты зависимы, p-value с поправкой на множественные проверки нет; повторные запуски на том же периоде не считаются независимыми опытами. Никакой доступ к капиталу не предоставляется."
                  : "Grid search creates data-snooping bias. Candidates are dependent and no multiple-testing-adjusted p-value is supplied. Repeated runs on the same period are not independent experiments. Capital permission is never granted."}
              </div>
            </div>
          ) : (
            <p className="mt-5 rounded-xl border border-dashed border-white/[.12] p-5 text-xs leading-6 text-[#8c97a4]">
              {ru ? "Загрузите 500–2 000 свечей (Kraken подходит) и запустите ограниченный отбор. Не подставляем фиктивные результаты."
                  : "Load 500–2,000 candles (Kraken works), then run bounded screening. No fabricated results."}
            </p>
          )}
        </section>

        <section className="alpha-panel mt-7" aria-label="Prospective Research Journal">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-3xl">
              <p className="alpha-overline !text-[#e98a79]">05 / PROSPECTIVE REFERENCE JOURNAL</p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight">{ru ? "Журнал будущих наблюдений" : "Prospective observation journal"}</h2>
              <p className="mt-3 text-xs leading-6 text-[#9aa3b0]">{ru
                ? "Фиксируем исследовательское направление ДО закрытия следующей часовой свечи. После повторной загрузки настоящих данных фиксируем исход. Данные хранятся только в этом браузере: это НЕ подтверждённый paper trading, НЕ журнал исполнений, НЕ торговый результат."
                : "Lock a research stance BEFORE the next hourly candle closes. Refresh observed data later to settle its reference outcome. Records live only in this browser: NOT verified paper trading, fills or real PnL."}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="alpha-secondary" onClick={exportJournal}><Download className="size-4" />{ru ? "Экспорт журнала" : "Export journal"}</button>
              <button type="button" className="alpha-primary" disabled={!evolution?.shortlisted.length || source !== "KRAKEN_PUBLIC_SPOT_XBTUSD_1H" || busy}
                onClick={lockFutureReference}><CircleDot className="size-4" />{ru ? "Зафиксировать прогноз" : "Lock next reference"}</button>
            </div>
          </div>
          {journalError ? <p role="alert" className="mt-4 text-sm leading-6 text-[#f19c8d]">{journalError}</p> : null}
          <p className="mt-4 font-mono text-[11px] text-[#a2abb7]">
            {ru ? "Записей в браузере" : "Local observations"}: {researchJournal.length}
            {" · "}{ru ? "В ожидании" : "Pending"}: {researchJournal.filter((x) => x.state === "PENDING").length}
            {" · "}{ru ? "Наблюдены" : "Observed"}: {researchJournal.filter((x) => x.state === "OBSERVED").length}
          </p>
          {researchJournal.length ? (
            <div className="mt-4 space-y-2">
              {[...researchJournal].reverse().slice(0, 8).map((row) => (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[.08] bg-[#090c10] px-4 py-3" key={row.id}>
                  <div className="min-w-0">
                    <p className="font-mono text-xs font-semibold text-[#e7ebef]">{row.modelId} / {row.exposure === 1 ? "LONG" : row.exposure === -1 ? "SHORT" : "WAIT"}</p>
                    <p className="mt-1 text-[10px] text-[#8995a1]">{new Date(row.targetOpenTimeMs).toISOString()} · {ru ? "Выдано:" : "Locked:"} {row.issuedAt}</p>
                  </div>
                  <div className="text-right font-mono text-[11px] text-[#e9a69a]">{row.state === "PENDING"
                    ? (ru ? "ОЖИДАЕМ НОВУЮ СВЕЧУ" : "WAITING FOR NEXT CLOSED CANDLE")
                    : (ru ? "НАБЛЮДЕНИЕ" : "OBSERVED REFERENCE") + ": " + percent(row.observation!.hypotheticalNetPct)}</div>
                </div>
              ))}
            </div>
          ) : <div className="mt-5 rounded-xl border border-dashed border-white/[.12] p-5 text-xs leading-6 text-[#8f99a5]">
            {ru ? "Нет подтверждённых будущих наблюдений. Загрузите Kraken, запустите 156-модельный отбор и нажмите «Зафиксировать прогноз» до закрытия следующей свечи." : "No forward observations yet. Load Kraken, screen 156 variants and lock a reference before the next hourly candle closes."}
          </div>}
          <p className="mt-4 text-[11px] leading-6 text-[#8d98a4]">{ru
            ? "Оценка использует гипотетические цены закрытия и фиксированную модель издержек открытия/закрытия. Нет доказанных сделок, достоверного времени исполнения, независимого хранения или защиты от изменения localStorage."
            : "Outcomes use idealized close reference prices with estimated open/close costs. No fills, executable timing, independent storage or tamper-proof localStorage."}</p>
        </section>

        <section className="alpha-panel mt-7" aria-label="VETO Research Memory">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-3xl">
              <p className="alpha-overline !text-[#e98a79]">06 / VETO RESEARCH MEMORY · SCIENTIFIC TRACE</p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight">{ru ? "Научная память исследований" : "Scientific research memory"}</h2>
              <p className="mt-3 text-xs leading-6 text-[#a0aab5]">{ru
                ? "Теперь у Alpha Factory есть отдельный закрытый серверный журнал научных событий в базе VETO: последовательная нумерация, SHA-256 цепочка и запрет изменения событий. Это пока инфраструктура: публичная страница не подключена к приватному журналу, а автоматическое сохранение требует отдельного защищённого подключения."
                : "Alpha Factory now has a private server-side scientific event ledger in VETO's database, with sequential receipt numbers, a SHA-256 chain and mutation guards. This is infrastructure only: the public page does not access private receipts and automatic persistence requires a separately secured connection."}</p>
            </div>
            <span className="alpha-status">{ru ? "СЕРВЕРНЫЙ КОННЕКТОР НЕ АКТИВЕН" : "SERVER INGEST NOT ACTIVE"}</span>
          </div>
          <div className="mt-6 grid gap-3 md:grid-cols-3">
            <div className="rounded-xl border border-white/[.09] bg-[#0b0f15] p-4">
              <Database className="size-5 text-[#e98978]" />
              <h3 className="mt-4 text-sm font-semibold text-[#eaecf0]">{ru ? "Отдельный журнал" : "Independent research ledger"}</h3>
              <p className="mt-2 text-xs leading-6 text-[#929daa]">{ru
                ? "Закрытая таблица в существующей базе VETO. Обычный пользователь не получает доступ к экспериментальным записям."
                : "A private table in the existing VETO database. Guest accounts cannot access internal research receipts."}</p>
            </div>
            <div className="rounded-xl border border-white/[.09] bg-[#0b0f15] p-4">
              <GitBranch className="size-5 text-[#e98978]" />
              <h3 className="mt-4 text-sm font-semibold text-[#eaecf0]">{ru ? "Цепочка доказательств" : "Chained evidence receipts"}</h3>
              <p className="mt-2 text-xs leading-6 text-[#929daa]">{ru
                ? "Каждая серверная запись ссылается на хеш предыдущей. Это позволяет обнаруживать изменения внутри цепочки, но не заменяет независимый архив или подпись."
                : "Each database event hashes its predecessor. This detects inconsistent chains but is not a cryptographic signature or independent immutable archive."}</p>
            </div>
            <div className="rounded-xl border border-white/[.09] bg-[#0b0f15] p-4">
              <ShieldCheck className="size-5 text-[#e98978]" />
              <h3 className="mt-4 text-sm font-semibold text-[#eaecf0]">{ru ? "Жёсткая граница риска" : "Enforced research boundary"}</h3>
              <p className="mt-2 text-xs leading-6 text-[#929daa]">{ru
                ? "Записи о гипотезах не могут предоставить доступ к капиталу, управляющим моделям или исполнению ордеров."
                : "Research receipts never authorize capital allocation, model promotion or order execution."}</p>
            </div>
          </div>
          <div className="mt-5 rounded-xl border border-[#d96f60]/20 bg-[#d96f60]/[.045] p-4 text-xs leading-6 text-[#9fa9b5]">
            <p className="font-semibold text-[#f0b0a5]">{ru ? "ЧТО ПОДТВЕРЖДЕНО / ЧТО ЕЩЁ НЕТ" : "PROVISIONED / STILL DISCONNECTED"}</p>
            <p className="mt-2">{ru
              ? "Приватная таблица создана. Проверены два события настройки и одна настоящая агрегированная инвентаризация прежних данных VETO. Это ещё не автоматические ежедневные эксперименты, не доказательство прибыли и не независимый архив. Для непрерывной памяти необходимо запустить защищённый исследовательский процесс с серверным секретом и проверить GitHub Actions."
              : "The private table has two infrastructure receipts and one genuine aggregate inventory receipt from VETO's existing records. This is not autonomous daily experimentation, verified alpha or an independently backed-up archive. Continuous memory requires a secured backend credential and a verified research runner."}</p>
            <p className="mt-2">{ru ? "Локальные записи этого браузера: " : "Records on this device: "}<strong className="font-mono text-[#e8e8ea]">{researchJournal.length}</strong>. {ru ? "Они не синхронизированы с защищённой базой." : "These have not been synchronized to the private database."}</p>
          </div>
        </section>


        <section className="alpha-panel mt-7" aria-label="First Verified Research Finding AF-A001">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-3xl">
              <p className="alpha-overline !text-[#e98a79]">07 / EMPIRICAL RESEARCH · A001</p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight">
                {ru ? "Первый проверенный исследовательский результат" : "First measured research finding"}
              </h2>
              <p className="mt-3 text-xs leading-6 text-[#abb4c0]">
                {ru
                  ? "Проверили настоящие сохранённые исторические отчёты VETO. Обнаружили серьёзный пробел в исследовательском покрытии: в отчётах выбранных версий нет ни одной метки ENTER. Это не означает, что торговый бот сломан или что нужно ослаблять правила риска."
                  : "Audited real stored historical VETO backtest reports. Found a material research-coverage gap: neither inspected model version has an ENTER sample in its reports. This does not prove the trading bot is broken or justify weaker risk rules."}
              </p>
            </div>
            <span className="alpha-status">{ru ? "НАБЛЮДЕНИЕ · НЕ ТОРГОВЫЙ СИГНАЛ" : "OBSERVATION · NO TRADE SIGNAL"}</span>
          </div>
          <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Metric eyebrow={ru ? "Исторических отчётов v0.3" : "Observed v0.3 reports"}
              value={VETO_EMPIRICAL_A001.modelV03.reports.toLocaleString("en-US")}
              note={ru ? "Окна пересекаются" : "Overlapping historical windows"} />
            <Metric eyebrow={ru ? "Без решений ENTER" : "v0.3 without any ENTER sample"}
              value="100%" note="3,085 / 3,085" />
            <Metric eyebrow={ru ? "Более половины WAIT" : "v0.3 WAIT-majority reports"}
              value="100%" note="3,085 / 3,085" />
            <Metric eyebrow={ru ? "Срединное перекрытие окон" : "Median adjacent overlap"}
              value="88.7%" note={ru ? "Независимость не доказана" : "Not independent observations"} />
          </div>
          <div className="mt-5 rounded-2xl border border-white/[.08] bg-[#090d13] p-5 sm:p-6">
            <p className="font-mono text-xs font-semibold tracking-wider text-[#e7ebef]">
              {ru ? "ПОКРЫТИЕ НА ИСТОРИЧЕСКИХ ОТЧЁТАХ" : "HISTORICAL REPORT COVERAGE"}
            </p>
            <div className="mt-6 space-y-5" role="img"
              aria-label={ru
                ? "v0.3: 100% отчётов без ENTER; 100% с большинством WAIT; v0.2: 62.94% с большинством WAIT"
                : "v0.3: 100 percent no ENTER; 100 percent WAIT majority; v0.2: 62.94 percent WAIT majority"}>
              {a001CoverageChart().map((row, index) => (
                <div key={row.name}>
                  <div className="mb-2 flex flex-wrap justify-between gap-2">
                    <span className="font-mono text-[11px] text-[#c2cbd4]">{row.name}</span>
                    <span className="font-mono text-xs font-semibold text-[#f0f2f5]">
                      {row.percentage.toFixed(2)}% <span className="text-[#828e9e]">({row.numerator.toLocaleString("en-US")}/{row.denominator.toLocaleString("en-US")})</span>
                    </span>
                  </div>
                  <div className="h-3 overflow-hidden rounded-full bg-[#242e3b]">
                    <div className={"h-full rounded-full " + (index === 2 ? "bg-[#9daabd]" : "bg-[#df7868]")}
                      style={{ width: Math.max(0, Math.min(100, row.percentage)).toFixed(2) + "%" }} />
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-6 grid gap-4 border-t border-white/[.09] pt-5 text-xs sm:grid-cols-2">
              <div>
                <p className="alpha-overline">{ru ? "ПРОВЕРЯЕМАЯ ГИПОТЕЗА" : "PREDECLARED TEST"}</p>
                <p className="mt-2 leading-6 text-[#d0d7df]">{ru
                  ? "В v0.3 ≥80% отчётов не содержат ENTER и имеют большинство WAIT. Оба порога выполнены описательно; причинно-следственное объяснение не найдено."
                  : "At least 80% of v0.3 reports have no ENTER and majority WAIT. Both descriptive thresholds were met; the cause remains unknown."}</p>
              </div>
              <div>
                <p className="alpha-overline">{ru ? "НЕЗАВИСИМАЯ ОГОВОРКА" : "INDEPENDENCE / REPLICATION"}</p>
                <p className="mt-2 leading-6 text-[#d0d7df]">{ru
                  ? "9 094 отчёта разных версий — не 9 094 независимых эксперимента. Запись гипотезы сделана после просмотра одного примера; тест не был полностью слепым."
                  : "9,094 versioned reports are not independent experiments. The hypothesis was registered after viewing one example, so this was not fully blinded."}</p>
              </div>
            </div>
          </div>

          <div className="mt-5 rounded-2xl border border-[#e17061]/[.16] bg-[#0b1016] p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="alpha-overline !text-[#e79988]">A001 / SECONDARY DIAGNOSTIC · POST-HOC</p>
                <h3 className="mt-2 text-lg font-semibold text-[#eaedf1]">{ru ? "Почему исследовательский допуск не выдавал ENTER?" : "Why did research admission have no ENTER samples?"}</h3>
              </div>
              <span className="rounded-full border border-white/[.12] px-3 py-1 font-mono text-[10px] text-[#a4afba]">{ru ? "12 000 replay-записей" : "12,000 replay rows"}</span>
            </div>
            <p className="mt-3 max-w-3xl text-xs leading-6 text-[#a5b0bd]">{ru
              ? "Дополнительная выборка из 12 000 последних исторических записей модели v0.3: WAIT — 11 964; VETO — 36; ENTER — 0. Все оценки ниже значения 64, заданного политикой допуска по умолчанию. Но исторические настройки могли отличаться."
              : "Secondary sample of 12,000 recent historical v0.3 replay rows: 11,964 WAIT, 36 VETO, zero ENTER. Every score is below the current default admission threshold of 64. Effective historical policies may have differed."}</p>
            <div className="mt-6 space-y-4" role="img"
              aria-label={ru ? "6407 сигналов не преодолели издержки, 5593 без измеренного прогнозного преимущества, 1308 с деградацией данных" : "6407 below cost and risk hurdle, 5593 forecast edge unobserved, 1308 degraded data"}>
              {a001ReasonShares().map((row) => (
                <div key={row.label}>
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-[10px] tracking-wide text-[#c2cad3]">{row.label}</span>
                    <span className="font-mono text-xs text-[#e2e6ec]">{row.count.toLocaleString("en-US")} · {row.pct.toFixed(1)}%</span>
                  </div>
                  <div className="h-2.5 overflow-hidden rounded-full bg-[#29333f]">
                    <div className="h-full rounded-full bg-[#d48071]"
                      style={{ width: Math.max(0, Math.min(100, row.pct)).toFixed(2) + "%" }} />
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-5 border-t border-white/[.1] pt-4 text-xs leading-6 text-[#929faa]">
              {ru
                ? "Причины могут пересекаться (например, деградация данных). Исследование описательное и проведено после основного результата. Не доказана ошибка движка, неисправность торгового бота или необходимость снижать ограничения. Следующий шаг — проследить происхождение признаков и фактические политики по каждой записи."
                : "Reason categories can overlap (e.g. degraded data). This is post-hoc descriptive analysis. It does not establish a faulty engine, live bot outage, or justify relaxed thresholds. The next test must trace feature provenance and effective policies record by record."}
            </div>
            <p className="mt-3 break-all font-mono text-[10px] text-[#748497]">
              POST-HOC RECEIPT SHA-256: {VETO_EMPIRICAL_A001.diagnosticReplaySample.receiptSha256}
            </p>
          </div>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e17061]/25 bg-[#e17061]/[.045] p-4">
            <div>
              <p className="font-mono text-[11px] font-semibold text-[#ebb0a3]">
                {ru ? "ЧТО ПРОВЕРИТЬ СЛЕДУЮЩИМ" : "NEXT FALSIFIABLE INVESTIGATION"}
              </p>
              <p className="mt-2 max-w-2xl text-xs leading-6 text-[#adb8c3]">{ru
                ? "Разобрать причины WAIT/VETO, полноту признаков, результаты прогноза и состав replay-наборов. Не менять пороги допуска к сделкам до независимой проверки."
                : "Investigate WAIT/VETO reason codes, feature coverage, forecast readiness and replay cohort construction. Do not relax admission gates before independent review."}</p>
            </div>
            <span className="font-mono text-[10px] text-[#91a0ae]">A001 · CHAIN #2–3 · READ ONLY</span>
          </div>
          <p className="mt-4 break-all font-mono text-[10px] leading-6 text-[#87929f]">
            {ru ? "Срез UTC" : "As-of UTC"}: {VETO_EMPIRICAL_A001.cutoff} · SHA-256: {VETO_EMPIRICAL_A001.researchMemory.resultSha256}
          </p>
        </section>


        <section className="alpha-panel mt-7" aria-label="AF A002 admission coverage research">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-3xl">
              <p className="alpha-overline !text-[#e88e81]">08 / RESEARCH WATCH · A002</p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight">
                {ru ? "Проверили проблему на следующем временном срезе" : "Rechecked the anomaly on a later time slice"}
              </h2>
              <p className="mt-3 text-xs leading-6 text-[#a8b3be]">
                {ru
                  ? "На новом, но уже историческом срезе базы исследовательский допуск снова не сформировал ни одного ENTER. Это подтверждает повторение наблюдения в выбранной выборке, но не доказывает, что причины одинаковые или что бот не работает."
                  : "A later, but still historical, research cohort again recorded no ENTER. The coverage pattern repeated in this sample, but the reason is not proven and no live bot failure can be inferred."}
              </p>
            </div>
            <span className="alpha-status">{ru ? "ОГРАНИЧЕННЫЙ СРЕЗ · НЕ LIVE" : "CAPPED HISTORICAL SAMPLE"}</span>
          </div>
          <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Metric eyebrow={ru ? "Сохранённых replay-записей" : "Recorded replay observations"}
              value={VETO_EMPIRICAL_A002.observedRows.toLocaleString("en-US")}
              note={ru ? "Последние 15 000, остальные исключены" : "Most recent 15,000; prior rows excluded"} />
            <Metric eyebrow={ru ? "WAIT в исследовательских записях" : "WAIT in sampled decisions"}
              value="100%" note="15,000 / 15,000" />
            <Metric eyebrow={ru ? "Оценка ниже 64" : "Score below current default 64"}
              value="100%" note={ru ? "Историческая политика может отличаться" : "Historical policy may differ"} />
            <Metric eyebrow={ru ? "Максимум оценки" : "Maximum observed score"}
              value={VETO_EMPIRICAL_A002.maxScore.toFixed(2)} note={ru ? "Только в ограниченной выборке" : "Bounded sample only"} />
          </div>
          <div className="mt-5 rounded-2xl border border-white/[.08] bg-[#090d13] p-4 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="font-mono text-xs font-semibold tracking-[.08em] text-[#edf0f3]">
                {ru ? "НАБЛЮДАЕМЫЕ ЗАПИСИ ПО 10 МИНУТАМ" : "SAMPLED OBSERVATIONS / 10-MIN UTC"}
              </p>
              <span className="font-mono text-[10px] text-[#95a2af]">13:10–15:20 UTC · 2026-10-10</span>
            </div>
            <div className="mt-6 overflow-x-auto pb-2">
              <div className="flex h-40 min-w-[620px] items-end gap-2 border-b border-white/[.15] px-1 pb-2" role="img"
                aria-label={ru ? "14 временных корзин из 15 000 исторических записей; во всех только WAIT" : "14 time buckets from 15,000 historical observations; all report WAIT"}>
                {a002Buckets().map((bar) => (
                  <div className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2" key={bar.time}>
                    <span className="font-mono text-[9px] text-[#92a2b1]">{bar.n.toLocaleString("en-US")}</span>
                    <div className="w-full rounded-t bg-gradient-to-t from-[#7d332d] via-[#c86558] to-[#eb8f7b]"
                      style={{height: Math.max(5,bar.fraction*112).toFixed(1)+"px"}} />
                    <span className="font-mono text-[9px] text-[#9dabb8]">{bar.time}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="mt-5 grid gap-3 border-t border-white/[.08] pt-4 text-xs sm:grid-cols-2">
              <div>
                <p className="alpha-overline">{ru ? "НЕТ ПРОГНОЗНОГО ПРЕИМУЩЕСТВА" : "FORECAST EDGE UNOBSERVED"}</p>
                <p className="mt-1 font-mono text-2xl text-[#f0f2f5]">{VETO_EMPIRICAL_A002.withoutNetEdge.toLocaleString("en-US")}</p>
                <p className="mt-1 text-[11px] text-[#97a3af]">{ru ? "Причина указана в исторических отчётах" : "Historical gate reason, not a causal attribution"}</p>
              </div>
              <div>
                <p className="alpha-overline">{ru ? "НИЖЕ ИЗДЕРЖЕК И ПРЕМИИ ЗА РИСК" : "BELOW COST AND RISK HURDLE"}</p>
                <p className="mt-1 font-mono text-2xl text-[#f0f2f5]">{VETO_EMPIRICAL_A002.belowCostRiskHurdle.toLocaleString("en-US")}</p>
                <p className="mt-1 text-[11px] text-[#97a3af]">{ru ? "Результат исследовательской оценки, не сделка" : "Research evaluation, not a trade fill"}</p>
              </div>
            </div>
          </div>
          <div className="mt-4 rounded-xl border border-[#e18a78]/[.23] bg-[#d86f5f]/[.055] p-4 text-xs leading-6 text-[#a9b3bf]">
            <p className="font-semibold text-[#edaf9f]">{ru ? "ВАЖНО: ГРАНИЦЫ ВЫВОДА" : "IMPORTANT: RESEARCH LIMITS"}</p>
            <p className="mt-2">{ru
              ? "Запрос взял последние 15 000 записей из окна 12:40–15:30 UTC, поэтому более ранние строки этого окна не проверены. Данные существовали до регистрации гипотезы — это не настоящий прогноз будущего. Повторяющиеся решения не являются независимыми опытами. Безопасные торговые ограничения мы не меняли."
              : "This query took the newest 15,000 rows from 12:40–15:30 UTC; earlier rows inside that window are excluded. The data existed before preregistration, so this was not a prospective forecast. Repeated observations are not independent trials. Risk gates remain unchanged."}</p>
            <p className="mt-2">{ru
              ? "Подготовлен серверный Watchdog: он будет проверять следующие закрытые трёхчасовые окна, обнаруживать отсутствие данных и сохранять только исследовательские события. Нужен отдельный защищённый секрет и работающий GitHub Actions — автоматическое наблюдение пока НЕ запущено."
              : "A server-side coverage watchdog is staged to check future completed three-hour windows, detect missing data and store research-only receipts. It still requires a private credential and a working scheduled runner; continuous monitoring is NOT active."}</p>
          </div>
          <p className="mt-4 break-all font-mono text-[10px] leading-5 text-[#8a96a3]">
            A002 · {VETO_EMPIRICAL_A002.observedUTC} · SHA-256 {VETO_EMPIRICAL_A002.chain.resultHash}
          </p>
        </section>

        <section className="alpha-panel mt-7" aria-label="Alpha Factory A003 score mechanism">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-3xl">
              <p className="alpha-overline !text-[#e98a79]">09 / ADMISSION FORENSICS · A003</p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight">
                {ru ? "Почему исследовательский скоринг остаётся ниже допуска" : "Why historical admission scores stay below the gate"}
              </h2>
              <p className="mt-3 text-xs leading-6 text-[#aab6c3]">{ru
                ? "Проверили математическую цепочку принятия решений на реальных исторических replay-записях. Исходную оценку удалось независимо пересчитать из сохранённых факторов с точностью до сотых. Это проверка формулы, а не доказательство, что прогнозы прибыльны."
                : "Reconstructed the actual historical score calculation from stored factor values and confidence. The calculation matches the stored scores to rounding precision. This verifies the arithmetic, not model accuracy or profitability."}</p>
            </div>
            <span className="alpha-status">{ru ? "ПРОВЕРЕНА ФОРМУЛА · НЕ ALPHA" : "EQUATION VERIFIED · NOT ALPHA"}</span>
          </div>
          <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Metric eyebrow={ru ? "Исторических replay-оценок" : "Historical replay score rows"}
              value={VETO_EMPIRICAL_A003.sampleSize.toLocaleString("en-US")}
              note={ru ? "Ограниченная последняя выборка" : "Capped latest historical cohort"} />
            <Metric eyebrow={ru ? "Формула совпала" : "Score reconstruction within tolerance"}
              value="100%" note={ru ? "12 000 / 12 000 проверенных" : "12,000 of 12,000 checked"} />
            <Metric eyebrow={ru ? "Средняя оценка допуска" : "Mean admission score"}
              value={VETO_EMPIRICAL_A003.score.mean.toFixed(2)}
              note={ru ? "Порог 64 — текущий код по умолчанию" : "64 is the current code default"} />
            <Metric eyebrow={ru ? "Средняя уверенность" : "Mean model confidence"}
              value={(100*VETO_EMPIRICAL_A003.score.meanConfidence).toFixed(1)+"%"}
              note={ru ? "Исторические конфигурации могут отличаться" : "Historical policy configuration unverified"} />
          </div>
          <div className="mt-5 rounded-2xl border border-white/[.08] bg-[#090d13] p-5 sm:p-6">
            <p className="font-mono text-xs font-semibold tracking-[.08em] text-[#e9edf1]">{ru ? "РАСПРЕДЕЛЕНИЕ СОХРАНЁННЫХ ОЦЕНОК" : "OBSERVED HISTORICAL ADMISSION SCORES"}</p>
            <p className="mt-2 text-xs leading-5 text-[#94a3b1]">{ru ? "Четыре диапазона баллов. Красная линия допуска 64 вне наблюдаемого диапазона (максимум 57,05)." : "Four measured score buckets. The current code-default 64 lies outside the observed range (max 57.05)."}</p>
            <div className="mt-6 grid grid-cols-4 items-end gap-3" role="img"
              aria-label={ru ? "1 запись 20–30, 1199 записей 30–40, 9029 записей 40–50 и 1771 запись 50–60" : "1 record score 20-30, 1199 score 30-40, 9029 score 40-50, 1771 score 50-60"}>
              {a003ScoreBars().map((bar,index)=>(
                <div key={bar.from} className="flex min-w-0 flex-col gap-2">
                  <span className="text-center font-mono text-xs text-[#e2e8ee]">{bar.n.toLocaleString("en-US")}</span>
                  <div className="flex h-32 items-end overflow-hidden rounded bg-[#161d29]">
                    <div className={"w-full rounded-t " + (index===2?"bg-[#eb8a78]":"bg-[#7c909f]")}
                      style={{height:Math.max(2,bar.fraction*128).toFixed(1)+"px"}} />
                  </div>
                  <span className="text-center font-mono text-[10px] text-[#95a4b1]">{bar.from}–{bar.to}</span>
                </div>
              ))}
            </div>
            <div className="mt-6 rounded-xl border border-[#e48a75]/20 bg-[#e48a75]/[.045] p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="font-mono text-xs font-semibold text-[#ebad9d]">{ru ? "КЛЮЧЕВАЯ ДИАГНОСТИКА: ПАРНЫЕ НАПРАВЛЕНИЯ" : "KEY DIAGNOSTIC: PAIRED DIRECTIONS"}</p>
                <span className="font-mono text-xs text-[#e7e9ed]">500 LONG / 500 SHORT</span>
              </div>
              <div className="mt-3 h-3 overflow-hidden rounded-full bg-[#29333d]">
                <div className="h-full w-1/2 rounded-l-full bg-[#e68170]" />
              </div>
              <p className="mt-3 text-xs leading-6 text-[#adb8c4]">{ru
                ? "В дополнительном срезе из 1 000 записей оказалось всего 500 уникальных пар «актив + момент времени»: модель проверяет LONG и SHORT по отдельности. Их математические факторы имеют противоположный знак, поэтому нулевая средняя направленность НЕ означает пропажу данных."
                : "In a separate 1,000-row sample there were only 500 unique symbol/time combinations: LONG and SHORT are evaluated separately. Their signed directional factors cancel in an average, so a zero mean directional score does NOT mean missing market features."}</p>
            </div>
            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-white/[.08] p-4">
                <p className="alpha-overline">{ru ? "Средний скор до уверенности" : "Mean score before confidence"}</p>
                <p className="mt-2 font-mono text-2xl text-[#f0f1f4]">{VETO_EMPIRICAL_A003.pairedDrilldown.averageRawScore.toFixed(2)}</p>
                <p className="mt-2 text-[11px] text-[#96a2ae]">{ru ? "Только 1 000 парных записей" : "Separate paired 1,000-row sample"}</p>
              </div>
              <div className="rounded-xl border border-white/[.08] p-4">
                <p className="alpha-overline">{ru ? "Средний штраф ликвидности" : "Mean liquidity penalty"}</p>
                <p className="mt-2 font-mono text-2xl text-[#f0f1f4]">{VETO_EMPIRICAL_A003.pairedDrilldown.averageLiquidityPenalty.toFixed(2)}</p>
                <p className="mt-2 text-[11px] text-[#96a2ae]">{ru ? "Отнимается при расчёте оценки" : "Subtracted in code's score formula"}</p>
              </div>
              <div className="rounded-xl border border-white/[.08] p-4">
                <p className="alpha-overline">{ru ? "Совпадение расчёта" : "Mean reconstruction error"}</p>
                <p className="mt-2 font-mono text-2xl text-[#f0f1f4]">{VETO_EMPIRICAL_A003.reconstruction.meanAbsoluteError.toFixed(4)}</p>
                <p className="mt-2 text-[11px] text-[#96a2ae]">{ru ? "На 12 000 записей основного среза" : "Across 12,000 main-slice rows"}</p>
              </div>
            </div>
          </div>
          <div className="mt-4 rounded-xl border border-white/[.09] bg-[#0b1016] p-4 text-xs leading-6 text-[#a5b2bf]">
            <p className="font-semibold text-[#eef1f4]">{ru ? "НАУЧНОЕ ОБЪЯСНЕНИЕ И ГРАНИЦЫ" : "WHAT THE RESULT DOES AND DOES NOT PROVE"}</p>
            <p className="mt-2">{ru
              ? "Низкая историческая оценка объясняется вычислениями самой политики и наблюдаемыми факторами: направленные сигналы, штраф ликвидности и уверенность. Но пока нельзя определить, ошибочна ли политика или сигналы действительно слабые. Существующие пороги риска не изменены; данные исторические, пересекающиеся и ограничены по объёму."
              : "Observed low historical scores are consistent with the policy's documented calculation, including directional factors, liquidity penalty and confidence. This does not establish whether the policy is flawed or forecasts are weak. No risk gates were altered; samples are retrospective, overlapping and capped."}</p>
          </div>
          <p className="mt-4 break-all font-mono text-[10px] leading-6 text-[#83909e]">
            A003 · SHA-256 {VETO_EMPIRICAL_A003.researchMemory.resultSha256}
          </p>
        </section>

        <section className="alpha-panel mt-7" aria-label="Alpha Factory A004 Forecast Edge Reality Check">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-3xl">
              <p className="alpha-overline !text-[#e48b7b]">10 / FORECAST EDGE REALITY CHECK · A004</p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight">
                {ru ? "Есть ли у прогнозов настоящее преимущество?" : "Does the forecast actually clear the risk hurdle?"}
              </h2>
              <p className="mt-3 text-xs leading-6 text-[#aebbc6]">
                {ru
                  ? "Проверили новую зафиксированную историческую выборку реальной базы VETO. У части решений есть прогноз. Но ни один из 966 прогнозов с известным последующим движением не преодолел требования текущей формулы допуска. Это не прибыльный сигнал: система могла правильно отказываться от слабых возможностей."
                  : "A genuine new, frozen historical VETO cohort shows that some directional forecasts exist. But none of the 966 forecasts with resolved outcome labels cleared the inspected code's admission edge hurdle. No profitable edge is established; rejecting them may be appropriate."}
              </p>
            </div>
            <span className="alpha-status">{ru ? "ПРОГНОЗЫ ИЗМЕРЕНЫ · АЛЬФА НЕ ДОКАЗАНА" : "FORECASTS MEASURED · ALPHA NOT PROVEN"}</span>
          </div>
          <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Metric eyebrow={ru ? "Исторических оценок" : "Historical replay evaluations"}
              value={VETO_EMPIRICAL_A004.replayRows.toLocaleString("en-US")}
              note={ru ? "1 076 пар LONG/SHORT" : "1,076 LONG/SHORT event pairs"} />
            <Metric eyebrow={ru ? "Прогноз был доступен" : "Forecast available"}
              value={VETO_EMPIRICAL_A004.forecast.available.toLocaleString("en-US")}
              note={ru ? "Из 2 152 записей" : "Of 2,152 candidate rows"} />
            <Metric eyebrow={ru ? "Прогноз преодолел издержки и риск" : "Forecasts clearing required edge"}
              value="0" note={ru ? "Из 966 проверяемых прогнозов" : "Of 966 with outcome labels"} />
            <Metric eyebrow={ru ? "Доказанное независимое преимущество" : "Independent predictive alpha"}
              value="—" note={ru ? "Нет надёжного подтверждения" : "Not established"} />
          </div>
          <div className="mt-5 grid gap-4 lg:grid-cols-2">
            <div className="rounded-2xl border border-white/[.09] bg-[#090d13] p-5">
              <p className="font-mono text-xs font-semibold text-[#e9ecf0]">{ru ? "ДОСТУПНОСТЬ ПРОГНОЗОВ" : "FORECAST DATA AVAILABILITY"}</p>
              <div className="mt-6 space-y-5">
                {a004ForecastStatusBars().map((bar,index)=>(
                  <div key={bar.label}>
                    <div className="mb-2 flex flex-wrap justify-between gap-2">
                      <span className="font-mono text-[10px] text-[#bfccd6]">{bar.label}</span>
                      <span className="font-mono text-xs text-[#e9ebef]">{bar.n.toLocaleString("en-US")}</span>
                    </div>
                    <div className="h-3 overflow-hidden rounded-full bg-[#283340]">
                      <div className={"h-full rounded-full "+(index===3?"bg-[#579887]":index===1?"bg-[#66788d]":"bg-[#df8371]")}
                        style={{width:(Math.max(0,Math.min(1,bar.fraction))*100).toFixed(2)+"%"}}/>
                    </div>
                  </div>
                ))}
              </div>
              <p className="mt-5 text-xs leading-6 text-[#97a5b2]">{ru
                ? "920 записей без совпадающей исторической выборки для прогнозирования. Доступный прогноз ещё не означает достаточно сильный прогноз."
                : "920 rows lacked matching model training history. Forecast availability alone does not mean predictive strength."}</p>
            </div>
            <div className="rounded-2xl border border-white/[.09] bg-[#090d13] p-5">
              <p className="font-mono text-xs font-semibold text-[#e9ecf0]">{ru ? "ПОСТФАКТУМ: УСТОЙЧИВОСТЬ ПО 5-МИНУТНЫМ ОКНАМ" : "POST-HOC: FIVE-MINUTE COUNTERFACTUAL WINDOWS"}</p>
              <p className="mt-2 text-[11px] leading-5 text-[#8f9eac]">{ru
                ? "Только 616 событий с двумя прогнозами. Выбираем направление, где исторический прогноз был выше. Это иллюстрация, не торговая стратегия и не реальный PnL."
                : "Only 616 matched events with both forecasts. The direction with the higher stored forecast is selected retrospectively. Illustrative counterfactuals only, not a trading strategy or actual PnL."}</p>
              <div className="mt-5 space-y-4" role="img"
                aria-label={ru ? "Доходности модели после условных издержек по четырём окнам: плюс 0.04, минус 0.61, плюс 0.41, плюс 1.46 базисных пункта" : "Modelled post-cost outcomes for four windows: +0.04, -0.61, +0.41 and +1.46 bps"}>
                {a004PostHocStabilityBars().map(x=>(
                  <div key={x.time}>
                    <div className="mb-2 flex items-center justify-between gap-2 font-mono text-xs text-[#c2cbd4]">
                      <span>{x.time} UTC · n={x.count}</span>
                      <span className={x.sign==="NEGATIVE"?"text-[#f29d94]":"text-[#91bdae]"}>
                        {x.modelledNetBps>0?"+":""}{x.modelledNetBps.toFixed(2)} bps
                      </span>
                    </div>
                    <div className="h-2.5 overflow-hidden rounded-full bg-[#25313c]">
                      <div className={"h-full rounded-full "+(x.sign==="NEGATIVE"?"bg-[#d87871]":"bg-[#79a997]")}
                        style={{width:(x.fraction*100).toFixed(2)+"%"}}/>
                    </div>
                  </div>
                ))}
              </div>
              <p className="mt-5 text-xs leading-6 text-[#a8b6bf]">{ru
                ? "Среднее выбранного направления: +0,32 bps. Простейший вариант «всегда SHORT» в этом же падающем отрезке: +1,78 bps. Результат выбранной модели хуже простой базы сравнения — доказанной альфы нет."
                : "Retrospective chosen-direction mean: +0.32 bps. A naive always-SHORT benchmark in the same bearish slice: +1.78 bps. The chosen direction underperformed that simple comparator; no alpha is demonstrated."}</p>
            </div>
          </div>
          <div className="mt-5 rounded-xl border border-[#e38c78]/25 bg-[#d87769]/[.055] p-4 text-xs leading-6 text-[#acb7c2]">
            <p className="font-semibold text-[#f0ae9d]">{ru ? "НАУЧНЫЕ ОГРАНИЧЕНИЯ / БЕЗ ТОРГОВ" : "SCIENTIFIC SAFEGUARDS / NO TRADING"}</p>
            <p className="mt-2">{ru
              ? "Данные исторические, а LONG и SHORT относятся к одним и тем же рыночным событиям. Для подтверждения преимущества нужны независимые будущие наблюдения, зафиксированная на момент прогноза версия обучающих данных и реальные издержки исполнения. В исходной гипотезе было слишком строгое сравнение net-оценки с gross-порогом; отдельно проверена точная формула допуска из кода, и ни один прогноз её не прошёл. Риск-порог не меняли."
              : "These are historical paired proposals, not independent prospective trades. To claim edge we need point-in-time training snapshots, independent future labels and actual execution costs. The original hypothesis used an overly strict net-versus-gross threshold; the exact code's gross forecast hurdle was checked separately and zero qualified. No risk policy was relaxed."}</p>
          </div>
          <p className="mt-4 break-all font-mono text-[10px] leading-5 text-[#8493a1]">
            A004 · {VETO_EMPIRICAL_A004.observedRangeUTC.join(" / ")} · SHA-256 {VETO_EMPIRICAL_A004.integrity.findingHash}
          </p>
        </section>




        <section className="alpha-panel mt-7" aria-label="AF A005 model training provenance reality check">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-3xl">
              <p className="alpha-overline !text-[#e79887]">13 / A005 · SOURCE-TRAINING PROVENANCE</p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight">{ru
                ? "Сколько рыночных фактов у нас действительно есть?"
                : "What does the model's historical training evidence actually represent?"}</h2>
              <p className="mt-3 text-xs leading-6 text-[#a9b6c4]">{ru
                ? "Проанализировали 4 000 последних реально сохранённых обучающих фактов VETO. Все исходные метки в этом срезе появились до материализации фактов — но количество строк не равно числу независимых событий."
                : "Audited the latest 4,000 real, materialized VETO forecast-training fact rows. The observed outcome timestamps precede fact materialization, but fact-row count is not the number of independent market experiments."}</p>
            </div>
            <span className="alpha-status">{ru ? "ИСТОЧНИКИ ПРОВЕРЕНЫ · ИСТОРИЯ ОБУЧЕНИЯ НЕ АТТЕСТОВАНА" : "SOURCE TIMESTAMPS PASS · CACHE UNATTESTED"}</span>
          </div>
          <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Metric eyebrow={ru ? "Реальные обучающие строки" : "Stored training facts"} value="4,000"
              note={ru ? "Последний ограниченный срез" : "Latest bounded snapshot"} />
            <Metric eyebrow={ru ? "Различные активы и моменты" : "Distinct asset/time events"} value="2,000"
              note={ru ? "Каждое LONG + SHORT — одна пара" : "Opposite directions share one event"} />
            <Metric eyebrow={ru ? "UTC-периодов по 5 минут" : "Five-minute market-time groups"} value="8"
              note={ru ? "НЕ восемь независимых экспериментов" : "NOT eight independent experiments"} />
            <Metric eyebrow={ru ? "Нарушений порядка времени" : "Invalid source time ordering"}
              value="0" note={ru ? "Не доказывает отсутствие утечки в истории" : "Does not attest historical cache inputs"} />
          </div>
          <div className="mt-5 grid gap-4 lg:grid-cols-[1.25fr_1fr]">
            <div className="rounded-2xl border border-white/[.09] bg-[#090d13] p-5">
              <div className="flex items-start justify-between gap-3">
                <p className="font-mono text-xs font-semibold tracking-wider text-[#edf0f3]">{ru
                  ? "ЛЕСТНИЦА ВЗАИМОЗАВИСИМЫХ НАБЛЮДЕНИЙ"
                  : "HIERARCHY OF CORRELATED OBSERVATIONS"}</p>
                <span className="font-mono text-[10px] text-[#9daab7]">REAL SOURCE · 4,000 ROWS</span>
              </div>
              <div className="mt-6 space-y-5">
                {a005LineageStages().map((stage,i)=>(
                  <div key={stage.level}>
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-[10px] tracking-wide text-[#b7c3ce]">{stage.level}</span>
                      <span className="font-mono text-base font-semibold text-[#edf1f4]">{stage.value.toLocaleString("en-US")}</span>
                    </div>
                    <div className="h-3 overflow-hidden rounded-full bg-[#273440]">
                      <div className={"h-full rounded-full "+(i===0?"bg-[#df8f7a]":i===1?"bg-[#bd8c80]":i===2?"bg-[#8c99a8]":"bg-[#7baca3]")}
                        style={{width:Math.max(0.75,100*stage.value/VETO_TRAINING_PROVENANCE_A005.sample.latestRows).toFixed(2)+"%"}}/>
                    </div>
                    <p className="mt-1.5 text-[11px] leading-5 text-[#8797a6]">{stage.note}</p>
                  </div>
                ))}
              </div>
              <p className="mt-5 rounded-lg border border-white/[.07] p-3 text-[11px] leading-5 text-[#a5b2be]">{ru
                ? "Эта визуализация показывает разные уровни группировки, а НЕ уменьшение эффективного статистического размера выборки. 4 000 записей распределены по 2 000 моментам актива, 80 группам «актив + 5 минут» и 8 временным интервалам."
                : "Different group-by granularities, NOT an estimate of effective statistical sample size: 4,000 candidate rows, 2,000 asset/events, 80 asset × five-minute groups and 8 UTC market-time windows."}</p>
            </div>
            <div className="rounded-2xl border border-white/[.09] bg-[#090d13] p-5">
              <p className="font-mono text-xs font-semibold tracking-wider text-[#edf0f3]">{ru
                ? "ПРОВЕРКА ЦЕПОЧКИ ВРЕМЕНИ ИСТОЧНИКА"
                : "SOURCE EVENT → RESOLUTION → MATERIALIZATION"}</p>
              <p className="mt-3 text-xs leading-6 text-[#9cabb9]">{ru
                ? "Время появления будущей метки и время загрузки факта соответствовали хронологии в изученных строках."
                : "Within this source sample, timestamps respect the required source-to-label-to-materialization order."}</p>
              <div className="mt-5 flex flex-col gap-3">
                {a005TimeIntegrityGates().map(g=>(
                  <div key={g.label} className="flex items-center justify-between gap-3 rounded-xl border border-[#79b099]/[.2] bg-[#6ea88b]/[.035] p-3">
                    <p className="text-xs text-[#aebac5]">{g.label}</p>
                    <span className="shrink-0 rounded-md border border-[#79b79b]/20 px-2 py-1 font-mono text-sm text-[#a5d7be]">{g.count}</span>
                  </div>
                ))}
              </div>
              <div className="mt-5 grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-white/[.08] p-3">
                  <p className="font-mono text-[10px] text-[#8899a8]">{ru ? "Медиана до получения метки" : "Median outcome maturation"}</p>
                  <p className="mt-2 font-mono text-xl text-[#e8edf1]">7.74 min</p>
                </div>
                <div className="rounded-xl border border-white/[.08] p-3">
                  <p className="font-mono text-[10px] text-[#8899a8]">{ru ? "95-й процентиль" : "P95 label maturity"}</p>
                  <p className="mt-2 font-mono text-xl text-[#e8edf1]">10.09 min</p>
                </div>
              </div>
              <p className="mt-4 text-[11px] leading-5 text-[#9aa9b7]">{ru
                ? "Внутри каждой пары исторические LONG/SHORT-доходности противоположны по знаку. Это нормальная математика двух направлений, а не доказательство ошибки обучения."
                : "The paired LONG/SHORT historical signed gross returns cancel for all 2,000 events. This is direction symmetry, NOT by itself a per-bucket forecaster double-counting bug."}</p>
            </div>
          </div>
          <div className="mt-5 rounded-xl border border-[#e6a085]/[.24] bg-[#d78371]/[.055] p-4 text-xs leading-6 text-[#adb9c5]">
            <p className="font-semibold text-[#f2ad99]">{ru ? "КЛЮЧЕВОЙ ПРОБЕЛ: ПОДТВЕРЖДЕНИЕ ИСТОРИИ ОБУЧЕНИЯ" : "CRITICAL GAP: POINT-IN-TIME TRAINING-CACHE PROVENANCE"}</p>
            <p className="mt-2">{ru
              ? "Даже если все обучающие факты записаны с правильными датами, у нас пока нет доказательства, какой конкретно снимок обучающего кэша был доступен каждому прогнозу на момент его создания. Для следующего этапа требуется неизменяемый хеш исходных обучающих фактов в момент прогноза. До этого статистическая «альфа» остаётся недоказанной."
              : "The source timestamps pass, but no independently frozen digest identifies the EXACT forecast-training cache contents available to each historic prediction. That forecast-specific input snapshot must be attested BEFORE subsequent outcomes; until then even a future-labelled pilot cannot establish genuine predictive alpha."}</p>
          </div>
          <div className="mt-4 break-all font-mono text-[10px] leading-5 text-[#82909e]">
            A005 · 2026-10-10 19:07—19:42 UTC · {VETO_TRAINING_PROVENANCE_A005.sample.latestRows.toLocaleString("en-US")} latest facts · SHA-256 {VETO_TRAINING_PROVENANCE_A005.auditReceipts.findingSha256}
          </div>
        </section>

        <section className="alpha-panel mt-7" aria-label="AF P002 six-hour prospective episode research protocol">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-3xl">
              <p className="alpha-overline !text-[#e78f80]">12 / P002 · CHRONOLOGICAL RESEARCH PROTOCOL</p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight">
                {ru ? "Исследования в разные моменты рынка, а не тысяча копий одного события"
                    : "Separate market episodes, not thousands of duplicates"}
              </h2>
              <p className="mt-3 text-xs leading-6 text-[#aab5c1]">{ru
                ? "После P001 выяснилось, что четыре актива были проверены почти одновременно — за 1,81 секунды. Новый P002 заранее определяет интервалы по шесть часов и конкретный актив для каждого. Если наблюдение пропущено, оно не подменяется удачным историческим примером."
                : "P001 revealed that four assets were observed within 1.81 seconds. P002 pre-registers one deterministic asset every six hours, reducing same-moment duplication. A missed observation stays missing; it cannot be replaced with a favorable historical example."}</p>
            </div>
            <span className="alpha-status">{ru ? "DB CRON АКТИВЕН · ПЕРВЫЙ ЗАПУСК НЕ ПОДТВЕРЖДЁН" : "DB CRON ENABLED · FIRST RUN NOT VERIFIED"}</span>
          </div>
          <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Metric eyebrow={ru ? "Реальные слоты с будущими метками" : "Source locks before future outcomes"} value="1"
              note="BTC · 2026-10-10 18:49:36 UTC" />
            <Metric eyebrow={ru ? "Зафиксированных вариантов" : "Frozen research candidates"} value="2"
              note={ru ? "Один актив и момент; LONG + SHORT" : "One symbol/time; LONG + SHORT"} />
            <Metric eyebrow={ru ? "Проверено будущих меток после фиксации" : "Future labels after source lock"} value="2 / 2"
              note="2026-10-10 18:59:45 UTC" />
            <Metric eyebrow={ru ? "Оценочная продолжительность" : "Minimum evidence collection period"} value="28D"
              note={ru ? "Цель исследования, не срок заработка" : "Collection target, not a profit forecast"} />
          </div>
          
          <div className="mt-5 rounded-2xl border border-[#e58a7c]/[.24] bg-[#090d13] p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="alpha-overline !text-[#eda394]">P002 / FIRST REAL FUTURE-LABEL RESULT · 2026-10-10</p>
                <h3 className="mt-2 text-xl font-semibold text-[#f1f2f4]">{ru
                  ? "Первое наблюдение: зафиксированный LONG оказался хуже SHORT"
                  : "First resolved episode: frozen LONG performed worse than SHORT"}</h3>
                <p className="mt-3 max-w-3xl text-xs leading-6 text-[#afbac5]">{ru
                  ? "Два прогноза BTC были сохранены до появления будущего результата. Спустя более 600 секунд обе исходные метки проверены, а прогнозы, источники и издержки сопоставлены с неизменённой записью. Замороженный выбор был LONG."
                  : "Two BTC directional references were frozen before any future outcome label existed. After the 600-second research maturity gate, both source labels and original forecast, score and cost fields were reconciled. The frozen forecast choice was LONG."}</p>
              </div>
              <span className="rounded-full border border-[#db8b7c]/30 px-3 py-1 font-mono text-[10px] text-[#eea79b]">{ru ? "ОТРИЦАТЕЛЬНЫЙ ИСХОД · ОДНО СОБЫТИЕ" : "NEGATIVE OUTCOME · ONE EVENT"}</span>
            </div>
            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              <Metric eyebrow={ru ? "Будущие метки после фиксации" : "Later labels verified after capture"}
                value="2 / 2" note={ru ? "Один рыночный момент BTC" : "One BTC market moment"} />
              <Metric eyebrow={ru ? "Зафиксированный выбор" : "Frozen forecast selected"} value="LONG"
                note={ru ? "До получения результата" : "Before any outcome was resolved"} />
              <Metric eyebrow={ru ? "Доказанная прибыльная альфа" : "Independently proven alpha"} value="—"
                note={ru ? "Один исход недостаточен" : "One event cannot prove any edge"} />
            </div>
            <div className="mt-6 rounded-xl border border-white/[.08] bg-[#0c111a] p-4 sm:p-5">
              <p className="font-mono text-xs font-semibold text-[#edf1f4]">{ru
                ? "УСЛОВНЫЙ РЕЗУЛЬТАТ ПОСЛЕ ПРЕДПОЛАГАЕМЫХ ИЗДЕРЖЕК" : "MODELLED OUTCOMES AFTER ASSUMED COSTS · BPS"}</p>
              <div className="mt-5 space-y-4" role="img"
                aria-label={ru ? "Выбранный LONG минус 1,01 базисного пункта, фиксированный LONG минус 1,01, фиксированный SHORT плюс 0,29" : "Chosen LONG minus 1.01 bps; fixed LONG minus 1.01; fixed SHORT plus 0.29"}>
                {p002ActualVsBaselineBars().map(row=>(
                  <div key={row.label}>
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-[11px] text-[#c2cbd4]">{row.label}</span>
                      <span className={"font-mono text-sm "+(row.positive?"text-[#89c6aa]":"text-[#ec9f93]")}>
                        {row.value>0?"+":""}{row.value.toFixed(4)} bps
                      </span>
                    </div>
                    <div className="relative h-3 rounded-full bg-[#283542]">
                      <span className="absolute inset-y-0 left-1/2 w-px bg-[#d5dce5]/40" />
                      <div className={"absolute inset-y-0 rounded-sm "+(row.positive?"left-1/2 bg-[#7bb399]":"right-1/2 bg-[#d87969]")}
                        style={{width:(row.fraction*50).toFixed(2)+"%"}} />
                    </div>
                  </div>
                ))}
              </div>
              <p className="mt-5 text-xs leading-6 text-[#a7b5c3]">{ru
                ? "SHORT оказался лучше всего на этом одном исторически измеренном следующем движении. Это не готовая стратегия и не биржевой PnL. Мы не будем менять направление прогнозов задним числом или снижать требования допуска."
                : "Fixed SHORT fared better on this one subsequently observed market move. This is NOT a deployable strategy or exchange PnL. We will not switch historical forecasts after the fact or relax admission thresholds."}</p>
            </div>
            <p className="mt-4 break-all font-mono text-[10px] text-[#82909e]">
              P002 FORWARD SHA-256: {VETO_PROSPECTIVE_P002.actualOutcomeAsOf.receiptSha}
            </p>
          </div>

<div className="mt-5 rounded-2xl border border-white/[.09] bg-[#090d13] p-5 sm:p-6">
            <div className="flex flex-wrap justify-between gap-3">
              <p className="font-mono text-xs font-semibold tracking-wide text-[#edf0f3]">{ru
                ? "ЗАФИКСИРОВАННОЕ РАСПИСАНИЕ · UTC" : "REGISTERED SIX-HOUR RESEARCH CLOCK · UTC"}</p>
              <span className="font-mono text-[10px] text-[#9dabb9]">{ru ? "4 возможности в сутки, НЕ 4 завершённых теста" : "Four opportunities per day, NOT four completed tests"}</span>
            </div>
            <div className="mt-5 grid gap-3 sm:grid-cols-5">
              {p002ScheduleMarkers().map((slot)=>(
                <div key={slot.at} className={"relative min-w-0 rounded-xl border p-4 "+
                  (slot.complete?"border-[#7ab39d]/30 bg-[#7ab39d]/[.075]":"border-white/[.09] bg-white/[.025]")}>
                  <div className="flex items-center justify-between gap-2">
                    <span className={"rounded-full px-2 py-0.5 font-mono text-[10px] "+
                      (slot.complete?"bg-[#82bd9f]/20 text-[#ace0c7]":"bg-[#798ba0]/10 text-[#a0acb8]")}>
                      {slot.complete?"LOCKED":"PLANNED"}
                    </span>
                    <span className={"h-2 w-2 rounded-full "+(slot.complete?"bg-[#8ac3a9]":"bg-[#657381]")} />
                  </div>
                  <p className="mt-5 font-mono text-xl font-semibold text-[#f0f3f5]">{slot.asset}</p>
                  <p className="mt-2 font-mono text-[11px] leading-5 text-[#9baab7]">
                    {slot.at.replace("T"," · ").replace("Z"," UTC")}
                  </p>
                </div>
              ))}
            </div>
            <p className="mt-5 text-xs leading-6 text-[#a7b4c1]">{ru
              ? "Два задания PostgreSQL pg_cron включены непосредственно в исследовательской базе: захват один раз в шесть часов и проверка созревших результатов каждый час. Это подтверждённые настройки, но первое фактическое выполнение по расписанию ещё не проверено. ETH, SOL, BNB и XRP пока не зафиксированы."
              : "Two PostgreSQL pg_cron jobs are ENABLED in VETO's private research database: six-hour pre-label capture and hourly later-label reconciliation. This verifies the schedule is configured, NOT that a scheduled run has executed. ETH, SOL, BNB and XRP remain planned, NOT captured."}</p>
          </div>
          
          <div className="mt-5 rounded-2xl border border-[#6cbaa2]/[.25] bg-[#0b1217] p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="alpha-overline !text-[#8ac6ae]">DB-NATIVE SCIENCE CLOCK / CRON OPERATIONS</p>
                <h3 className="mt-2 text-xl font-semibold text-[#eaf0f0]">{ru
                  ? "Сбор исследований запланирован в самом PostgreSQL"
                  : "Research scheduling is now installed directly in PostgreSQL"}</h3>
              </div>
              <span className="rounded-full border border-[#7fc1a4]/30 bg-[#5f9d85]/[.09] px-3 py-1 font-mono text-[10px] text-[#a6ddbd]">SCHEDULES ACTIVE · UTC</span>
            </div>
            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-white/[.09] bg-[#080e14] p-4">
                <p className="font-mono text-[10px] text-[#92a5b4]">{ru ? "ЗАХВАТ ПРОГНОЗОВ" : "PRE-OUTCOME CAPTURE"}</p>
                <p className="mt-2 font-mono text-lg text-[#eff3f3]">00:11 / 06:11</p>
                <p className="font-mono text-sm text-[#c6d1d9]">12:11 / 18:11 UTC</p>
                <p className="mt-2 text-[11px] text-[#86bda7]">pg_cron · job #3 · ENABLED</p>
              </div>
              <div className="rounded-xl border border-white/[.09] bg-[#080e14] p-4">
                <p className="font-mono text-[10px] text-[#92a5b4]">{ru ? "ПРОВЕРКА ИСХОДОВ" : "LATER-LABEL RECONCILIATION"}</p>
                <p className="mt-2 font-mono text-lg text-[#eff3f3]">HH:31 UTC</p>
                <p className="mt-1 font-mono text-[11px] text-[#a5b6c3]">{ru ? "Ежечасно, по сохранённым ID" : "Hourly, on frozen source IDs"}</p>
                <p className="mt-2 text-[11px] text-[#86bda7]">pg_cron · job #4 · ENABLED</p>
              </div>
              <div className="rounded-xl border border-[#73a38e]/[.25] bg-[#5c8f78]/[.055] p-4">
                <p className="font-mono text-[10px] text-[#b8cbbf]">{ru ? "ТЕСТ ПЛАНИРОВЩИКА" : "DATABASE SCHEDULER SMOKE"}</p>
                <p className="mt-2 font-mono text-lg text-[#9bd8b8]">PASS ✓</p>
                <p className="mt-1 font-mono text-[11px] text-[#9cb4ad]">2026-10-10 20:21 UTC</p>
                <p className="mt-2 text-[11px] text-[#96adab]">{ru ? "Тестовое задание удалено" : "Temporary smoke job removed"}</p>
              </div>
            </div>
            <p className="mt-5 text-xs leading-6 text-[#9eafbb]">{ru
              ? "Две научные SQL-команды также выполнились успешно непосредственно внутри pg_cron в 20:25 UTC: тестовые задания #6 и #7 закономерно вставили 0 записей вне нужного окна и были удалены. Исходные задания #3 и #4 остаются активными; их первый штатный запуск и новое рыночное событие пока не подтверждены."
              : "Both exact research SQL commands executed successfully in temporary pg_cron jobs #6/#7 at 20:25 UTC, correctly inserting zero rows outside the allowed capture window. The temporary jobs were removed. Real schedule jobs #3/#4 are active, but their first regular run and a NEW market episode have not yet been independently observed."}</p>
            <p className="mt-4 font-mono text-[10px] text-[#7b8c9b]">
              VERIFIED {VETO_PROSPECTIVE_P002.databaseCronVerifiedUTC} · SMOKE {VETO_PROSPECTIVE_P002.dbCronSmokeUTC}
            </p>
          </div>
          <div className="mt-5 rounded-2xl border border-white/[.09] bg-[#0b1016] p-5">
            <p className="font-mono text-xs font-semibold text-[#e8edf1]">{ru
              ? "НАУЧНЫЕ ПРЕДОХРАНИТЕЛИ · НЕ УСЛОВИЯ АВТОТОРГОВЛИ"
              : "SCIENCE CONTROLS · NEVER AUTONOMOUS TRADING GATES"}</p>
            <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {p002ScientificGates().map((gate,index)=>(
                <div className="flex items-start gap-3 rounded-xl border border-white/[.08] p-3" key={gate.label}>
                  <span className={"mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border font-mono text-[10px] "+
                    (gate.pass?"border-[#7fb79f]/35 bg-[#7fb79f]/10 text-[#b9e9d1]":"border-white/[.16] text-[#8a99a7]")}>
                    {gate.pass?"✓":index+1}
                  </span>
                  <div>
                    <p className="text-xs leading-5 text-[#bdcad3]">{gate.label}</p>
                    <p className="mt-1 font-mono text-[10px] text-[#8f9eab]">
                      {gate.pass?"RECORDED":ru?"ЕЩЁ НЕ ПОДТВЕРЖДЕНО":"NOT VERIFIED"}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="mt-4 rounded-xl border border-[#e48e7c]/[.25] bg-[#dd7d71]/[.055] p-4 text-xs leading-6 text-[#a9b6c3]">
            <p className="font-semibold text-[#efaa9c]">{ru ? "ВАЖНО: ЭТО НЕ LIVE-ПРИБЫЛЬ; ВЫПОЛНЕНИЕ CRON ЕЩЁ НЕ ПРОВЕРЕНО" : "IMPORTANT: NOT TRADING PROFITS; FIRST CRON RUN NOT VERIFIED"}</p>
            <p className="mt-2">{ru
              ? "Двадцать независимых по времени слотов за минимум 28 дней — предварительная цель накопления, а не научное доказательство альфы. Даже будущие метки не устранят неопределённость по обучающим данным. Ни один торговый лимит не изменён, ни одна сделка не исполнялась."
              : "At least 20 temporally separated slots over 28 days is only a preliminary data-collection target, never automatic evidence of alpha. Future labels alone will not resolve training-data provenance. Trading policy and live execution remain untouched."}</p>
          </div>
          <p className="mt-4 break-all font-mono text-[10px] leading-6 text-[#8391a1]">
            P002 · {VETO_PROSPECTIVE_P002.lastCheckedUTC} · SOURCE SHA-256 {VETO_PROSPECTIVE_P002.firstCapture.receiptSha}
          </p>
        </section>

        <section className="alpha-panel mt-7" aria-label="AF P001 prospective source reference pilot">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-3xl">
              <p className="alpha-overline !text-[#e38e7b]">11 / SCIENTIFIC METHOD · P001</p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight">
                {ru ? "Первый прогноз, замороженный до появления результата" : "First forecast reference frozen before the outcome"}
              </h2>
              <p className="mt-3 text-xs leading-6 text-[#a7b4c1]">{ru
                ? "После четырёх исследований исторических данных мы зафиксировали новую реальную выборку в закрытой исследовательской памяти VETO: 4 независимые по идентификатору пары «актив + время» и 8 вариантов LONG/SHORT. В момент фиксации ни один будущий результат ещё не был известен."
                : "After four retrospective studies, we froze a new source-reference cohort in VETO's private research ledger: four unique asset/time pairs and eight LONG/SHORT candidates. None of their future outcome labels was available when the snapshot was taken."}</p>
            </div>
            <span className="alpha-status">{ru ? "ЗАМОРОЖЕНО ДО РЕЗУЛЬТАТА" : "LOCKED BEFORE OUTCOME"}</span>
          </div>
          <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Metric eyebrow={ru ? "Исходных рыночных событий" : "Unique asset/time events"} value="4"
              note={ru ? "Два направления для каждого" : "One LONG and SHORT each"} />
            <Metric eyebrow={ru ? "Зафиксированных оценок" : "Frozen candidate evaluations"} value="8"
              note={ru ? "Без перезаписи и подбора задним числом" : "No post-hoc candidate reselection"} />
            <Metric eyebrow={ru ? "Метки будущего в момент снимка" : "Future labels at source lock"} value="0"
              note="2026-10-10 · 18:15:59 UTC" />
            <Metric eyebrow={ru ? "Доказанная альфа" : "Independent alpha established"}
              value="—" note={ru ? "4 события недостаточны для статистики" : "Four events cannot establish significance"} />
          </div>
          <div className="mt-5 rounded-2xl border border-white/[.08] bg-[#090d13] p-4 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="font-mono text-xs font-semibold text-[#f0f2f4]">
                {ru ? "ПРОТОКОЛ ПРЕДВАРИТЕЛЬНОЙ ФИКСАЦИИ" : "PRE-LABEL SOURCE INTEGRITY PROTOCOL"}
              </p>
              <span className="font-mono text-[10px] text-[#94a3af]">P001 / FOUR SCIENTIFIC GATES</span>
            </div>
            <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {p001ScientificStages().map((s,i)=>(
                <div key={s.id} className={"rounded-xl border p-4 " +
                  (s.ready?"border-[#79a995]/[.29] bg-[#79a995]/[.06]":"border-white/[.08] bg-white/[.025]")}>
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-mono text-xs text-[#b6c0cb]">0{i+1}</span>
                    <span className={"h-2 w-2 rounded-full "+(s.ready?"bg-[#81baa1]":"bg-[#5f6975]")} />
                  </div>
                  <p className="mt-5 font-mono text-[10px] font-semibold tracking-wider text-[#edf1f4]">{s.id}</p>
                  <p className="mt-2 font-mono text-[10px] leading-5 text-[#929eaa]">{s.phase}</p>
                </div>
              ))}
            </div>
            <p className="mt-5 text-xs leading-6 text-[#a3b0bd]">{ru
              ? "Каждое событие и прогноз записаны до возникновения будущего результата. Позже исследовательское сравнение обязано брать те же идентификаторы, проверять неизменность исходного снимка и выдерживать минимальный интервал 300 секунд. Пропавшая метка останется пропуском, а не искусственным результатом."
              : "Every proposed forecast and its source identifier was frozen while its future outcome was unresolved. Later research must use the same identifiers, verify source immutability and honor at least 300 seconds of maturity. Missing outcomes remain missing, never manufactured."}</p>
          </div>

          {VETO_PROSPECTIVE_P001.verifiedFutureOutcomes && (
            <div className="mt-5 rounded-2xl border border-white/[.1] bg-[#0a0f16] p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="alpha-overline !text-[#ec9b8a]">P001 / FORWARD OUTCOME · FIRST COMPLETE SOURCE LABELS</p>
                  <h3 className="mt-2 text-xl font-semibold text-[#edf0f3]">{ru
                    ? "Первые будущие результаты: четыре выбора SHORT оказались неудачными"
                    : "First later labels: four frozen SHORT choices performed poorly"}</h3>
                  <p className="mt-2 max-w-3xl text-xs leading-6 text-[#a6b4c0]">{ru
                    ? "Все 8 будущих меток появились ПОСЛЕ фиксации. Результаты сопоставлены только с исходными четырьмя событиями. Все четыре зафиксированных прогноза выбрали SHORT, а направление рынка оказалось неблагоприятным для них."
                    : "All eight source outcome labels arrived AFTER the pre-label lock. We reconciled the same original four asset/time events without reselection. All four frozen forecast pairs selected SHORT, which performed poorly in the subsequent source labels."}</p>
                </div>
                <span className="rounded-full border border-[#e58f7b]/[.28] bg-[#d87568]/[.08] px-3 py-1 font-mono text-[10px] text-[#eeaa99]">
                  {ru ? "ОТРИЦАТЕЛЬНЫЙ РЕЗУЛЬТАТ · МАЛАЯ ВЫБОРКА" : "NEGATIVE RESULT · TINY SAMPLE"}
                </span>
              </div>
              <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <Metric eyebrow={ru ? "Будущих меток проверено" : "Later source outcomes matched"}
                  value="8 / 8" note={ru ? "4 пары актив + время" : "Four paired asset/time events"} />
                <Metric eyebrow={ru ? "Исторический прогноз выбрал" : "Frozen prediction selected"}
                  value="4 SHORT" note={ru ? "0 LONG; не изменялось задним числом" : "Zero LONG; no hindsight reselection"} />
                <Metric eyebrow={ru ? "Положительных условных исходов" : "Positive modelled selected events"}
                  value="0 / 4" note={ru ? "Не являются исполненными сделками" : "No executed trade fills"} />
                <Metric eyebrow={ru ? "Независимо подтверждённая альфа" : "Independently verified alpha"}
                  value="—" note={ru ? "Нет статистической мощности" : "No statistical power"} />
              </div>
              <div className="mt-6 rounded-xl border border-white/[.08] bg-[#090c12] p-4 sm:p-5">
                <p className="font-mono text-[11px] font-semibold tracking-wider text-[#dde5eb]">
                  {ru ? "ГИПОТЕТИЧЕСКИЙ РЕЗУЛЬТАТ ПОСЛЕ ПРЕДПОЛАГАЕМЫХ ИЗДЕРЖЕК · bps" : "MODELLED RETURNS AFTER ASSUMED COSTS · BPS"}
                </p>
                <div className="mt-5 space-y-4" role="img"
                  aria-label={ru ? "Выбранный прогноз: минус 10.70 bps, всегда LONG: плюс 9.14 bps, всегда SHORT: минус 10.70 bps" : "Frozen forecast choice minus 10.70 basis points, fixed LONG plus 9.14 basis points, fixed SHORT minus 10.70 basis points"}>
                  {p001CounterfactualBars().map(row=>(
                    <div key={row.key}>
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-[10px] text-[#c4ccd6]">{row.label}</span>
                        <span className={"font-mono text-sm "+(row.value>=0?"text-[#99c9b2]":"text-[#f09f90]")}>
                          {row.value>0?"+":""}{row.value.toFixed(2)} bps
                        </span>
                      </div>
                      <div className="relative h-3 rounded-full bg-[#26323e]">
                        <span className="absolute inset-y-0 left-1/2 w-px bg-[#d7e0e8]/50" />
                        <div className={"absolute inset-y-0 rounded-sm "+(row.value>=0?"left-1/2 bg-[#74b39e]":"right-1/2 bg-[#d67767]")}
                          style={{ width:(Math.max(0,Math.min(1,row.magnitude))*50).toFixed(2)+"%" }} />
                      </div>
                    </div>
                  ))}
                </div>
                <p className="mt-5 text-xs leading-6 text-[#9cabb7]">{ru
                  ? "В этом коротком фрагменте LONG оказался лучше. Но четыре события не позволяют оценить статистическую значимость, реальную стоимость исполнения или будущую прибыльность. Даже воспроизводимое отрицательное наблюдение — полезный исследовательский результат."
                  : "Fixed LONG did better in this brief sample. Four correlated events cannot establish statistical significance, actual fill costs or future returns. A reproducible negative observation is still useful research."}</p>
              </div>
              <p className="mt-3 text-xs leading-6 text-[#b0bdc8]">{ru
                ? "Дополнительное ограничение: все четыре разных актива были оценены в интервале всего 1,81 секунды. Это один почти одновременный рыночный эпизод, а не четыре независимых эксперимента."
                : "Critical limitation: all four assets were evaluated within just 1.81 seconds. These are simultaneous market observations, not four independent experimental episodes."}</p>
              <p className="mt-4 break-all font-mono text-[10px] leading-6 text-[#8f9eac]">
                FORWARD RECEIPT SHA-256: {VETO_PROSPECTIVE_P001.verifiedFutureOutcomes.outcomeReceiptSha256}
              </p>
            </div>
          )}
          <div className="mt-4 rounded-xl border border-[#e28d7d]/[.22] bg-[#e18b79]/[.055] p-4 text-xs leading-6 text-[#abb7c4]">
            <p className="font-semibold text-[#eab29f]">{ru ? "ОГРАНИЧЕНИЯ НАУЧНОЙ ПРОВЕРКИ" : "SCIENTIFIC CAVEATS"}</p>
            <p className="mt-2">{ru
              ? "Фиксация до будущих меток действительно произошла в приватной базе. Но исходные прогнозы обучались на истории, а их обучающие снимки на каждый момент пока не аттестованы независимым источником. Четыре парных события — только технический пилот, а не проверенная стратегия. Нет сделок, средств или разрешения менять торговые пороги."
              : "The reference was genuinely recorded in the private database before source future labels existed. However, the underlying forecasting model's point-in-time training cache is not independently attested. Four paired events are a technical science pilot, not a validated strategy; no live orders, capital or policy edits are enabled."}</p>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 font-mono text-[10px] text-[#84929f]">
            <span>{ru ? "Последняя проверка меток" : "Last checked source labels"}: {VETO_PROSPECTIVE_P001.outcomeStatusAsOf}</span>
            <span className="break-all">SHA-256 {VETO_PROSPECTIVE_P001.frozenSourceReceiptHash}</span>
          </div>
        </section>

        <section className="alpha-panel mt-7" aria-label="VETO Historical Evidence Index">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-3xl">
              <p className="alpha-overline !text-[#ec9385]">07 / VETO DATA ASSET · FROZEN EVIDENCE INDEX</p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight">{ru ? "Данные, которые уже есть у VETO" : "What VETO has already observed"}</h2>
              <p className="mt-3 max-w-2xl text-xs leading-6 text-[#9ba6b3]">{ru
                ? "Это настоящий снимок агрегированных записей из существующей базы VETO, проверенный 10 октября 2026 года. Счётчики не обновляются в реальном времени. Они показывают масштабы сохранённых бэктестов, а не число независимых научных открытий или реальные сделки."
                : "A real, operator-verified aggregate snapshot of the existing VETO database, recorded October 10, 2026. These are frozen counts, not live counters, independent discoveries or real trading fills."}</p>
            </div>
            <span className="alpha-status">{ru ? "ЗАФИКСИРОВАННЫЙ СНИМОК" : "FROZEN VERIFIED SNAPSHOT"}</span>
          </div>
          <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Metric eyebrow={ru ? "Запусков исторической проверки" : "Historical backtest records"}
              value={VETO_EVIDENCE_CATALOG_BASELINE.counts.backtestRuns.toLocaleString("en-US")}
              note={ru ? "Окна и повторы пересекаются" : "May be overlapping test windows"} />
            <Metric eyebrow={ru ? "Исследовательских кандидатов" : "Research candidates"}
              value={String(VETO_EVIDENCE_CATALOG_BASELINE.counts.candidateHypotheses)}
              note={ru ? "17 HOLD · 1 RESEARCH_ELIGIBLE" : "17 HOLD · 1 research eligible"} />
            <Metric eyebrow={ru ? "Подтверждённых paper fills" : "Verified paper fills"}
              value={String(VETO_EVIDENCE_CATALOG_BASELINE.counts.modelledPaperFills)}
              note={ru ? "В этой таблице нет исполнений" : "No stored modeled fills in this source"} />
            <Metric eyebrow={ru ? "Подтверждённая независимая альфа" : "Independently validated alpha"}
              value="—" note={ru ? "Не следует из подсчёта записей" : "Cannot be inferred from run counts"} />
          </div>
          <div className="mt-5 rounded-2xl border border-white/[.08] bg-[#090d13] p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-mono text-xs font-semibold tracking-[.09em] text-[#e7e9ed]">{ru ? "РАСПРЕДЕЛЕНИЕ ЗАПИСЕЙ ПО ВЕРСИЯМ МОДЕЛЕЙ" : "RECORDED RUNS BY MODEL VERSION"}</p>
              <span className="font-mono text-[10px] text-[#7f8c98]">{ru ? "Не прибыльность" : "Not profit"} · 2026-10-10</span>
            </div>
            <div className="mt-6 space-y-6" role="img" aria-label={ru ? "6009 записей admission v0.2, 3077 записей admission v0.3" : "6009 recorded admission v0.2 runs and 3077 v0.3 runs"}>
              {evidenceShares().map((row, index) => (
                <div key={row.model}>
                  <div className="mb-2 flex flex-wrap items-end justify-between gap-2">
                    <span className="font-mono text-xs text-[#bdc6cf]">{row.model}</span>
                    <span className="font-mono text-xs font-semibold text-[#f0f0f2]">{row.count.toLocaleString("en-US")} <span className="text-[#83909c]">/ {(100 * row.fraction).toFixed(1)}%</span></span>
                  </div>
                  <div className="h-3 overflow-hidden rounded-full bg-[#242e3b]">
                    <div className={"h-full rounded-full " + (index === 0 ? "bg-[#e17061]" : "bg-[#99a9bb]")}
                      style={{ width: (row.fraction * 100).toFixed(2) + "%" }} />
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-7 flex flex-wrap items-center justify-between gap-3 border-t border-white/[.08] pt-4">
              <div className="min-w-0">
                <p className="alpha-overline">{ru ? "ДАТА НАБЛЮДЕНИЯ" : "OBSERVED AT"}</p>
                <p className="mt-1 font-mono text-xs text-[#d4dce4]">{VETO_EVIDENCE_CATALOG_BASELINE.observedAt.replace("T", " ").slice(0, 19)} UTC</p>
              </div>
              <div className="min-w-0 text-left sm:text-right">
                <p className="alpha-overline">{ru ? "НАУЧНЫЙ ЖУРНАЛ / ЦЕПОЧКА" : "RESEARCH MEMORY RECEIPT"}</p>
                <p className="mt-1 max-w-[330px] break-all font-mono text-[10px] text-[#a1aab7]">
                  #{VETO_EVIDENCE_CATALOG_BASELINE.audit.sequence} · SHA256 {VETO_EVIDENCE_CATALOG_BASELINE.audit.rowSha256}
                </p>
              </div>
            </div>
          </div>
          <p className="mt-4 text-xs leading-6 text-[#9aa5b2]">{ru
            ? "Важно: 9 086 исторических запусков не означают 9 086 независимых экспериментов. Их периоды частично пересекаются. Статус RESEARCH_ELIGIBLE не означает подтверждённую доходность. Здесь нет доказательств работы торгового бота или paper-PnL."
            : "Important: 9,086 backtest rows are NOT 9,086 independent trials. Test periods overlap. RESEARCH_ELIGIBLE does not imply a profitable model. No actual bot or paper PnL evidence is established here."}</p>
        </section>

        <footer className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-white/[.09] pt-6 font-mono text-[10px] tracking-wider text-[#77818c]"><span>VETO / ALPHA FACTORY / RESEARCH PROTOTYPE V0.14 · DB-NATIVE RESEARCH CLOCK</span><span>RESEARCH ≠ VALIDATED EDGE ≠ EXECUTION AUTHORITY</span></footer>
      </div>
    </div>
  );
}
