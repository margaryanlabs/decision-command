import { useEffect, useMemo, useRef, useState } from "react";
import { fetchCandles } from "@/data/market/market-intelligence";
import { formatVetoPrice } from "@/domain/veto-price-format";
import { classifyWatchArchiveStorageEvent, readWatchArchive, writeWatchArchive,
  watchArchiveKey, VETO_WATCH_ARCHIVE_LIMIT, type WatchArchiveFailure } from "@/domain/veto-watch-archive";
import { ArrowUpRight, BellRing, Clock3, Eye, ShieldAlert, ShieldCheck, Trash2 } from "lucide-react";
import { closedAutoChartCandles, type AutoChartInterval, type AutoChartLevel, type AutoChartResult } from "@/domain/auto-chart-analysis";
import { advanceWatchedMarket, canEvaluateLocalChartWatch, canEvaluateWatchedMarket, newlyConfirmedWatches, pendingWatchedMarkets, resolveWatchSelectedLevel, projectWatchEvidence } from "@/domain/veto-charts-watch-center";
import {
  advanceScenarioWatchFromSnapshot, createScenarioWatch, isFreshScenarioWatchAnchor,
  scenarioWatchesForDisplay, type ScenarioWatch,
} from "@/domain/veto-charts-scenario-watch";

const LIMIT = VETO_WATCH_ARCHIVE_LIMIT;
const fmt = formatVetoPrice;
const stamp = (v: number, ru: boolean) => new Date(v).toLocaleString(
  ru ? "ru-RU" : "en-US",
  { timeZone: "UTC", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }
) + " UTC";

export type WatchPrefill = {
  nonce: number;
  symbol: string;
  interval: AutoChartInterval;
  kind: AutoChartLevel["kind"];
  price: number;
};

export function VetoChartsScenarioWatch(props:Parameters<typeof ScopedScenarioWatch>[0]){
  return <ScopedScenarioWatch key={watchArchiveKey(props.owner)} {...props}/>;
}
function ScopedScenarioWatch({
  symbol, interval, result, ready, replaying, ru, onSelectLevel, onWatchEvents, watchPrefill, owner,
}: {
  symbol: string;
  interval: AutoChartInterval;
  result: AutoChartResult;
  ready: boolean;
  replaying: boolean;
  ru: boolean;
  onSelectLevel: (level: AutoChartLevel | null) => void;
  onWatchEvents: (confirmed: ScenarioWatch[]) => void;
  watchPrefill: WatchPrefill | null;
  owner:string|null;
}) {
  const STORAGE_KEY=watchArchiveKey(owner);
  const [watches, setWatches] = useState<ScenarioWatch[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [storageFailed, setStorageFailed] = useState(false);
  const [storageIssue, setStorageIssue] = useState<WatchArchiveFailure | null>(null);
  const rawArchiveRef = useRef<string | null>(null);
  const savedWatchesRef = useRef<ScenarioWatch[] | null>(null);
  const watchEventsRef = useRef(onWatchEvents);
  watchEventsRef.current = onWatchEvents;
  const [levelKey, setLevelKey] = useState("");
  const [confirmations, setConfirmations] = useState<1 | 2>(2);
  const [anchorWarning, setAnchorWarning] = useState<string | null>(null);
  const [remoteMonitor, setRemoteMonitor] = useState<"IDLE" | "CHECKING" | "READY" | "DEGRADED" | "PAUSED">("IDLE");
  const [remoteCheckedAt, setRemoteCheckedAt] = useState<number | null>(null);
  const [visibilityEpoch, setVisibilityEpoch] = useState(0);
  const watchesRef = useRef(watches);
  watchesRef.current = watches;
  const watchSetupRef = useRef<HTMLDivElement | null>(null);
  const appliedPrefillRef = useRef<number | null>(null);
  const [prefillUnavailable, setPrefillUnavailable] = useState(false);

  // An invalid boundary chosen on ETH must not disable the form after moving
  // to BTC/SOL. Each instrument/timeframe starts with a clean user selection.
  useEffect(() => {
    setPrefillUnavailable(false);
    setLevelKey("");
    setAnchorWarning(null);
  }, [symbol, interval]);

  useEffect(() => {
    // Never turn corrupt empty-string or future-version data into an empty
    // archive. Preserve original bytes for explicit user export instead.
    try {
      const read = readWatchArchive(window.localStorage, STORAGE_KEY, LIMIT);
      if (read.ok) {
        rawArchiveRef.current = read.raw;
        savedWatchesRef.current = read.watches;
        setWatches(read.watches);
      } else {
        setStorageFailed(true);
        setStorageIssue(read.reason);
      }
    } catch {
      // Accessing window.localStorage itself may throw SecurityError.
      setStorageFailed(true);
      setStorageIssue("UNAVAILABLE");
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded || storageFailed || watches === savedWatchesRef.current) return;
    let saved;
    try {
      saved = writeWatchArchive(
        window.localStorage, STORAGE_KEY, rawArchiveRef.current, watches, LIMIT,
      );
    } catch {
      setStorageIssue("UNAVAILABLE");
      setStorageFailed(true);
      if (savedWatchesRef.current !== null) setWatches(savedWatchesRef.current);
      return;
    }
    if (!saved.ok) {
      setStorageIssue(saved.reason);
      setStorageFailed(true);
      // A failed write must not leave an unsaved new watch or a falsely
      // confirmed status displayed as though it were durable.
      if (savedWatchesRef.current !== null) setWatches(savedWatchesRef.current);
      return;
    }
    rawArchiveRef.current = saved.raw;
    const before = savedWatchesRef.current;
    savedWatchesRef.current = watches;
    // Confirmation notices must follow a successful archive write, never
    // a failed quota/security/conflict write. Hydration sets the baseline.
    if (before !== null) {
      const confirmed = newlyConfirmedWatches(before, watches);
      if (confirmed.length) watchEventsRef.current(confirmed);
    }
  }, [loaded, storageFailed, watches]);

  useEffect(() => {
    if (!loaded || storageFailed) return;
    const onExternalChange = (event: StorageEvent) => {
      const decision = classifyWatchArchiveStorageEvent(
        event, () => window.localStorage, STORAGE_KEY, rawArchiveRef.current,
      );
      if (decision === "IGNORE") return;
      // Unknown access or a stale tab must suspend both local persistence and
      // remote polling: never assert that a changed archive is monitored.
      if (decision === "CONFLICT") setStorageIssue("CONFLICT");
      else setStorageIssue("UNAVAILABLE");
      setStorageFailed(true);
    };
    window.addEventListener("storage", onExternalChange);
    return () => window.removeEventListener("storage", onExternalChange);
  }, [loaded, storageFailed]);

  // A previously READY monitor must never stay visibly READY after entering
  // Replay or losing archive access: both states disable remote polling.
  useEffect(() => {
    if (replaying || storageFailed) setRemoteMonitor("PAUSED");
  }, [replaying, storageFailed]);

  // The browser may retain a READY result while a tab is suspended. Resuming
  // must re-check source freshness instead of treating cached rows as live.
  useEffect(() => {
    const onVisibility = () => setVisibilityEpoch(n => n + 1);
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  // Active chart: use only its independently validated live OHLCV snapshot.
  // Never advance a local watch while replaying, loading, or source-stale.
  useEffect(() => {
    if (!loaded || storageFailed || !ready || replaying ||
        document.visibilityState !== "visible" ||
        !canEvaluateLocalChartWatch(result, interval, Date.now())) return;
    setWatches(prev => {
      let changed = false;
      const next = prev.map(watch => {
        if (watch.symbol !== symbol || watch.interval !== interval ||
            watch.status !== "WATCHING") return watch;
        const advanced = advanceScenarioWatchFromSnapshot(watch, result.rows);
        if (advanced !== watch) changed = true;
        return advanced;
      });
      return changed ? next : prev;
    });
  }, [loaded, storageFailed, ready, replaying, result, symbol, interval, visibilityEpoch]);

  // Watch Center: while this PAGE is open, query other watched markets.
  // Group by instrument/timeframe, freeze request time before fetching, refuse
  // failed/stale responses and never backfill missing confirmation candles.
  // Deliberately no server jobs, service workers or background delivery claims.
  useEffect(() => {
    if (!loaded || storageFailed || replaying) return;
    let stopped = false;
    let busy = false;
    let rerunWhenFree = false;
    let activeController: AbortController | null = null;
    // A function call avoids TypeScript wrongly treating tab visibility as
    // immutable across awaited requests and visibilitychange events.
    const tabIsHidden = () => document.visibilityState === "hidden";
    const run = async () => {
      if (stopped || busy || tabIsHidden()) return;
      const markets = pendingWatchedMarkets(watchesRef.current, symbol, interval);
      if (!markets.length) {
        setRemoteMonitor("IDLE");
        return;
      }
      busy = true;
      setRemoteMonitor("CHECKING");
      let errors = 0;
      let interrupted = false;
      for (const market of markets) {
        if (stopped || tabIsHidden()) {
          interrupted = true;
          break;
        }
        const requestedAt = Date.now();
        const controller = new AbortController();
        activeController = controller;
        let timeout: number | undefined;
        const deadline = new Promise<never>((_, reject) => {
          timeout = window.setTimeout(() => {
            controller.abort();
            reject(new Error("WATCH_SOURCE_TIMEOUT"));
          }, 15_000);
        });
        try {
          const raw = await Promise.race([
            fetchCandles(market.symbol, market.interval, 240, controller.signal),
            deadline,
          ]);
          if (stopped || controller.signal.aborted) continue;
          const closed = closedAutoChartCandles(raw, market.interval, requestedAt - 1);
          if (!canEvaluateWatchedMarket(closed, market.interval, requestedAt)) {
            errors++;
            continue;
          }
          setWatches(before =>
            advanceWatchedMarket(before, market.symbol, market.interval, closed, requestedAt));
        } catch {
          if (!stopped) errors++;
        } finally {
          if (timeout !== undefined) window.clearTimeout(timeout);
          activeController = null;
        }
      }
      if (!stopped) {
        if (interrupted || tabIsHidden()) {
          setRemoteMonitor("PAUSED");
        } else {
          setRemoteCheckedAt(Date.now());
          setRemoteMonitor(errors ? "DEGRADED" : "READY");
        }
      }
      busy = false;
      // A visibility-change can fire while the previous fetch is aborting.
      // Recheck promptly after it actually settles, not 90 seconds later.
      if (!stopped && rerunWhenFree && !tabIsHidden()) {
        rerunWhenFree = false;
        void run();
      }
    };
    void run();
    const pollTimer = window.setInterval(() => void run(), 90_000);
    const onVisible = () => {
      if (!tabIsHidden()) {
        if (busy) rerunWhenFree = true;
        else void run();
      } else {
        rerunWhenFree = false;
        // Hidden tabs are not guaranteed to execute timers. Abort the active
        // request and explicitly disclose that checking has paused.
        activeController?.abort();
        setRemoteMonitor("PAUSED");
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      activeController?.abort();
      window.clearInterval(pollTimer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [loaded, storageFailed, replaying, symbol, interval]);

  const options = useMemo(() =>
    [...result.supports, ...result.resistances],
    [result.supports, result.resistances]
  );
  const key = (level: AutoChartLevel) => level.kind + ":" + level.price;
  useEffect(() => {
    if (!watchPrefill || appliedPrefillRef.current === watchPrefill.nonce ||
        watchPrefill.symbol !== symbol || watchPrefill.interval !== interval ||
        replaying || !ready || result.status !== "READY") return;
    appliedPrefillRef.current = watchPrefill.nonce;
    // The selected price is itself part of the research condition. Even a
    // tiny tolerance-based substitution changes what the user agreed to watch.
    // The only acceptable auto-prefill is the SAME exact verified threshold.
    const matched = resolveWatchSelectedLevel(
      options, watchPrefill.kind + ":" + watchPrefill.price,
      result.lastCloseTime,
    );
    if (!matched) {
      setPrefillUnavailable(true);
      return;
    }
    setPrefillUnavailable(false);
    setLevelKey(matched.kind + ":" + matched.price);
    setConfirmations(2);
    watchSetupRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [watchPrefill, symbol, interval, replaying, ready, result.status, options]);
  const currentLevel = resolveWatchSelectedLevel(options, levelKey, result.lastCloseTime);
  const active = scenarioWatchesForDisplay(watches, symbol, interval, replaying);
  // A warning belongs to the exact observed market/close; a market switch or
  // a new source candle cannot inherit an unrelated stale-anchor warning.
  const watchContextKey = symbol + ":" + interval + ":" + result.lastCloseTime;
  const warningApplies = anchorWarning === watchContextKey &&
    result.lastCloseTime != null &&
    !isFreshScenarioWatchAnchor(interval, result.lastCloseTime, Date.now());
  const elsewhere = replaying ? [] : watches.filter(w =>
    w.symbol !== symbol || w.interval !== interval);
  const otherActiveCount = elsewhere.filter(w => w.status === "WATCHING").length;
  const otherFinishedCount = elsewhere.length - otherActiveCount;

  function create() {
    if (!loaded || storageFailed || !ready || replaying ||
        !currentLevel || prefillUnavailable || result.lastCloseTime == null || watches.length >= LIMIT) return;
    const createdAt = Date.now();
    if (!isFreshScenarioWatchAnchor(interval, result.lastCloseTime, createdAt)) {
      setAnchorWarning(watchContextKey);
      return;
    }
    const watch = createScenarioWatch({
      // A double-tap can occur inside one millisecond. Unique IDs avoid
      // poisoning the archive with indistinguishable local observations.
      id: symbol + "-" + interval + "-" + result.lastCloseTime +
        "-" + createdAt + "-" + crypto.randomUUID(),
      symbol, interval, level: currentLevel, confirmationBars: confirmations,
      createdAt, anchorCloseTime: result.lastCloseTime,
    });
    if (watch) {
      setAnchorWarning(null);
      // Prevent rapid successive clicks from silently evicting an existing
      // watch; the state updater rechecks the limit against its CURRENT value.
      setWatches(previous => previous.length >= LIMIT ? previous : [watch, ...previous]);
    }
  }
  function remove(id: string) {
    if (storageFailed || !loaded) return;
    setWatches(previous => previous.filter(w => w.id !== id));
  }

  function backupOriginalWatches() {
    try {
      // Always export original raw bytes, even when a future schema cannot be
      // parsed. Never overwrite or migrate records implicitly.
      const original = localStorage.getItem(STORAGE_KEY);
      if (original === null) return;
      const url = URL.createObjectURL(
        new Blob([original], { type: "text/plain;charset=utf-8" }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = "veto-scenario-watches-original-" + Date.now() + ".txt";
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setStorageFailed(true);
    }
  }

  return <section className="v6-watch" aria-label={ru ? "Наблюдение за сценарием" : "Scenario Watch"}>
    <header className="v6-watch-head">
      <div className="v6-watch-title"><BellRing size={16}/><strong>{ru?"VETO · Наблюдение за сценарием":"VETO Scenario Watch"}</strong></div>
      <span>OPEN PAGE / CLOSED BARS</span>
    </header>
    <p>{ru
      ? "Зафиксируй условие на подтверждённом уровне. VETO отметит только новые закрытые свечи, появившиеся после создания наблюдения."
      : "Pin a condition on a confirmed level. Only new closed candles after watch creation can confirm it."}</p>
    <ol className="v46-watch-guide" data-v46-watch-guide aria-label={
      ru ? "Как работает наблюдение" : "How scenario monitoring works"}>
      <li><b>01</b><span>{ru ? "Выбрать подтверждённый уровень" : "Choose a verified level"}</span></li>
      <li><b>02</b><span>{ru ? "Определить число закрытий" : "Set closed-bar confirmation"}</span></li>
      <li><b>03</b><span>{ru ? "Запустить проверку в открытой вкладке" : "Start checks while this tab is open"}</span></li>
    </ol>
    <div className="v29-watch-monitor" data-watch-monitor={remoteMonitor}>
      <strong>{ru ? "Мониторинг других открытых наблюдений" : "Other watched markets"}</strong>
      <span>{storageFailed
        ? (ru ? "Мониторинг остановлен: архив недоступен" : "Monitoring stopped: archive unavailable")
        : replaying
          ? (ru ? "Исторический режим: мониторинг остановлен" : "Historical replay: monitoring stopped")
        : remoteMonitor === "IDLE"
        ? (ru ? "Нет наблюдений для других рынков" : "No other markets to monitor")
        : remoteMonitor === "CHECKING"
          ? (ru ? "Проверяем закрытые свечи…" : "Checking closed bars…")
          : remoteMonitor === "PAUSED"
            ? (ru ? "Пауза: вкладка скрыта" : "Paused while the tab is hidden")
        : remoteMonitor === "DEGRADED"
            ? (ru ? "Часть источников недоступна — подтверждение отложено" :
              "Some sources unavailable — confirmation withheld")
            : (ru ? "Последняя проверка завершена" : "Last check completed")}</span>
      {remoteCheckedAt != null && remoteMonitor !== "IDLE" && <small>
        {ru ? "Попытка проверки: " : "Last attempt: "}{stamp(remoteCheckedAt, ru)}
      </small>}
    </div>
    <div ref={watchSetupRef} className="v6-watch-setup" data-v29-watch-setup>
      <label>{ru ? "Уровень" : "Observed level"}
        <select value={currentLevel ? key(currentLevel) : ""} disabled={!ready || replaying}
          onChange={e => { setLevelKey(e.target.value); setPrefillUnavailable(false); }}>
          <option value="">{options.length
            ? (ru ? "Выбери проверенный уровень" : "Choose a verified level")
            : (ru ? "Проверенных уровней нет" : "No verified levels")}</option>
          {options.map(level => <option key={key(level)} value={key(level)}>
            {level.kind==="resistance" ? (ru ? "Сопротивление " : "Resistance ") :
              (ru ? "Поддержка " : "Support ")}{fmt(level.price)}
          </option>)}
        </select>
      </label>
      <label>{ru ? "Подтверждение" : "Confirmation"}
        <select value={confirmations} disabled={!ready || replaying}
          onChange={e => setConfirmations(Number(e.target.value) as 1 | 2)}>
          <option value={1}>{ru?"1 закрытие":"1 close"}</option>
          <option value={2}>{ru?"2 закрытия подряд":"2 consecutive closes"}</option>
        </select>
      </label>
      {!prefillUnavailable && levelKey && !currentLevel && <small className="v6-watch-caution" role="alert">
        <ShieldAlert size={13}/>{ru
          ? "Выбранный уровень изменился или недоступен. Выбери текущий подтверждённый уровень."
          : "Selected level changed or is unavailable. Choose a current verified level."}
      </small>}
      {prefillUnavailable && <small className="v6-watch-caution" role="alert">
        <ShieldAlert size={13}/>{ru
          ? "Уровень сценария больше не подтверждён в текущем источнике. Выбери новый проверенный уровень."
          : "Scenario boundary is no longer confirmed in this source. Choose a currently verified level."}
      </small>}
      <button type="button" className="v6-watch-create" onClick={create}
        disabled={!loaded || storageFailed || !ready || replaying ||
          !currentLevel || prefillUnavailable || watches.length>=LIMIT}>
        <BellRing size={15}/>{ru?"Начать наблюдение":"Start watch"}
      </button>
      {replaying && <small className="v6-watch-caution"><ShieldAlert size={13}/>
        {ru
          ? "Историческая реконструкция: текущие локальные наблюдения скрыты, создание и проверка отключены."
          : "Historical reconstruction: present-day local watches are hidden; creation and evaluation are disabled."}</small>}
      {warningApplies && !replaying && <small className="v6-watch-caution" role="alert">
        <ShieldAlert size={13}/>
        {ru
          ? "Последняя свеча слишком старая для начала наблюдения. Обновите рыночные данные."
          : "The last closed candle is too old to start a watch. Refresh market data."}
      </small>}
      {storageFailed && <div className="v6-watch-recovery">
        <small className="v6-watch-caution" role="alert"><ShieldAlert size={13}/>
          {storageIssue === "CONFLICT"
            ? (ru
              ? "Архив изменён в другой вкладке. Сохранение и проверка отключены, чтобы не потерять данные. Обнови страницу после сохранения резервной копии."
              : "Another tab changed the watch archive. Writes and checks are suspended to prevent data loss. Back up the archive before reloading.")
            : storageIssue === "UNAVAILABLE"
              ? (ru
                ? "Браузер заблокировал сохранение наблюдений. Проверка отключена до восстановления доступа."
                : "The browser blocked watch storage. Checks are suspended until storage is available.")
              : (ru
                ? "Архив наблюдений повреждён или несовместим. Автоматические изменения отключены."
                : "Watch archive corrupted or incompatible. Automatic changes are disabled.")}
        </small>
        <button type="button" onClick={backupOriginalWatches}>
          {ru ? "Скачать исходные наблюдения" : "Download original watches"}
        </button>
      </div>}
    </div>
    <div className="v6-watch-count">
      <strong>{ru ? "Наблюдения для " : "Watches for "}{symbol} · {interval.toUpperCase()}</strong>
      <span>{active.length}</span>
    </div>
    {!replaying && active.length === 0 && <div className="v6-watch-empty">
      {ru ? "Наблюдений пока нет. Выбери уровень и количество закрытий." :
        "No watches yet. Choose a level and a close-confirmation condition."}</div>}
    {active.map(w => {
      const evidence=projectWatchEvidence(w,symbol,interval,result,Date.now(),
        ready&&!storageFailed&&loaded,replaying);
      const matched=ready&&!storageFailed?resolveWatchSelectedLevel(options,w.levelKind+":"+w.threshold,result.lastCloseTime):null;
      const evidenceLabels={VERIFIED_CONDITION:ru?"УСЛОВИЕ ПЕРЕПРОВЕРЕНО":"CONDITION RECHECKED",
        CHALLENGED:ru?"ПОДТВЕРЖДЕНИЕ ОСПОРЕНО":"CONFIRMATION CHALLENGED",
        UNAVAILABLE:ru?"ПЕРЕПРОВЕРКА НЕДОСТУПНА":"RECHECK UNAVAILABLE",
        OUT_OF_SCOPE:ru?"ВНЕ КОНТЕКСТА":"OUT OF SCOPE",
        WATCHING:ru?"НАБЛЮДЕНИЕ":"WATCHING",DATA_GAP:ru?"РАЗРЫВ ИСТОРИИ":"DATA GAP"};
      return <div className="v6-watch-item" key={w.id} data-watch-evidence={evidence.state}>
        <div className="v6-watch-item-top">
          <span className={"v6-watch-status "+(evidence.state==="VERIFIED_CONDITION"?"confirmed":evidence.state==="DATA_GAP"||evidence.state==="CHALLENGED"||evidence.state==="UNAVAILABLE"?"data_gap":"watching")}>
            {evidenceLabels[evidence.state]}
          </span>
          <button type="button" onClick={() => remove(w.id)} disabled={storageFailed}
            aria-label={ru ? "Удалить наблюдение" : "Delete watch"}><Trash2 size={15}/></button>
        </div>
        <strong>{w.levelKind==="resistance" ? (ru?"Выше ":"Above ") : (ru?"Ниже ":"Below ")}
          {fmt(w.threshold)}</strong>
        <p>{ru ? "Подтверждение: " : "Required confirmation: "}
          {w.confirmationBars === 1 ? (ru ? "1 закрытие" : "1 close") :
            (ru ? "2 закрытия подряд" : "2 consecutive closes")}
        </p>
        <div className="v6-watch-progress">
          <span>{ru?"Сохранённая серия":"Recorded consecutive closes"}</span>
          <b>{w.consecutiveCloses} / {w.confirmationBars}</b>
        </div>
        <small><Clock3 size={12}/>{ru?"Создан после: ":"Created after: "}{stamp(w.anchorCloseTime,ru)}</small>
        {w.status==="CONFIRMED" && w.confirmedAt!=null && <small className="v6-watch-proof">
          <ShieldCheck size={12}/>{ru?"Ранее записанное подтверждение: ":"Previously recorded confirmation: "}
          {stamp(w.confirmedAt,ru)}
        </small>}
        {evidence.state === "CHALLENGED" && (
          <p className="v6-watch-caution" role="alert">
            {ru
              ? "Внимание: в текущем источнике одна из подтверждающих свечей больше не удовлетворяет условию. Исторический локальный результат требует повторной проверки."
              : "A previously confirming close no longer meets the condition in the current feed. The local historical result needs review."}
          </p>
        )}
        {w.status==="CONFIRMED" && evidence.state === "UNAVAILABLE" && (
          <p className="v6-watch-caution">
            {ru
              ? "Исходные подтверждающие свечи отсутствуют или неоднозначны в загруженной истории; результат сейчас нельзя перепроверить."
              : "Original confirming candles are missing or ambiguous in the loaded history; the result cannot currently be rechecked."}
          </p>
        )}
        {w.status==="DATA_GAP" && <p className="v6-watch-caution">
          {ru ? "Между проверенными свечами обнаружен пропуск. Для нового подтверждения создай наблюдение заново." :
            "A missing closed candle was detected. Create a new watch to start a verified sequence."}
        </p>}
        {matched && <button type="button" className="v6-watch-highlight"
          onClick={() => onSelectLevel(matched)}>{ru?"Показать уровень":"Show level"} <ArrowUpRight size={12}/></button>}
      </div>;
    })}
    {(otherActiveCount > 0 || otherFinishedCount > 0) && <p className="v6-watch-other">
      <Eye size={13}/>
      {ru ? "Наблюдения других рынков: " : "Other markets: "}
      {otherActiveCount} {ru ? "активных" : "active"} · {otherFinishedCount} {ru ? "завершённых/с разрывом" : "finished/data-gap"}.
      {otherActiveCount > 0
        ? (ru ? " Активные проверяются только при открытой и видимой вкладке и доступных данных." :
          " Active watches are checked only while this tab is open, visible and data is available.")
        : (ru ? " Новых проверок для других рынков нет." : " No other market checks are pending.")}
    </p>}
    <div className="v6-watch-disclaimer"><ShieldCheck size={15}/>
      <span>{ru ? "Проверка работает только при открытой странице и наличии свежих данных. Никаких фоновых уведомлений, ордеров или серверной гарантии доставки. Выполнение условия — не прибыльная сделка." :
        "Checks run only while the page is open with fresh data. No background notifications, orders, or delivery guarantees. Condition met does not imply a profitable trade."}</span>
    </div>
  </section>;
}
