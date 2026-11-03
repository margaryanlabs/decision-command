import { useEffect, useMemo, useState } from "react";
import { ArrowUpRight, BellRing, Clock3, Eye, ShieldAlert, ShieldCheck, Trash2 } from "lucide-react";
import { type AutoChartInterval, type AutoChartLevel, type AutoChartResult } from "@/domain/auto-chart-analysis";
import {
  advanceScenarioWatch, auditConfirmedScenarioWatch, createScenarioWatch, isScenarioWatchArchive, isFreshScenarioWatchAnchor,
  scenarioWatchesForDisplay, type ScenarioWatch,
} from "@/domain/veto-charts-scenario-watch";

const STORAGE_KEY = "veto-charts-scenario-watches-v1";
const LIMIT = 10;
const fmt = (n: number) => new Intl.NumberFormat("en-US", {
  maximumFractionDigits: n < 10 ? 4 : n < 100 ? 3 : 2,
}).format(n);
const stamp = (v: number, ru: boolean) => new Date(v).toLocaleString(
  ru ? "ru-RU" : "en-US",
  { timeZone: "UTC", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }
) + " UTC";

export function VetoChartsScenarioWatch({
  symbol, interval, result, ready, replaying, ru, onSelectLevel,
}: {
  symbol: "BTC" | "ETH" | "SOL";
  interval: AutoChartInterval;
  result: AutoChartResult;
  ready: boolean;
  replaying: boolean;
  ru: boolean;
  onSelectLevel: (level: AutoChartLevel | null) => void;
}) {
  const [watches, setWatches] = useState<ScenarioWatch[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [storageFailed, setStorageFailed] = useState(false);
  const [levelKey, setLevelKey] = useState("");
  const [confirmations, setConfirmations] = useState<1 | 2>(2);
  const [anchorWarning, setAnchorWarning] = useState<string | null>(null);

  useEffect(() => {
    try {
      const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
      // A non-array or unreadable store is a recovery case, never an empty
      // watch list that may silently overwrite the previous user's data.
      if (!isScenarioWatchArchive(parsed, LIMIT))
        throw new Error("INVALID_SCENARIO_WATCH_STORE");
      setWatches(parsed);
    } catch { setStorageFailed(true); }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded || storageFailed) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(watches));
    } catch { setStorageFailed(true); }
  }, [loaded, storageFailed, watches]);

  // Only check watches for the currently observed live instrument. This
  // component deliberately never watches in the background or during replay.
  useEffect(() => {
    if (!loaded || storageFailed || !ready || replaying || result.status !== "READY") return;
    setWatches(prev => {
      let changed = false;
      const next = prev.map(watch => {
        if (watch.symbol !== symbol || watch.interval !== interval ||
            watch.status !== "WATCHING") return watch;
        const advanced = advanceScenarioWatch(watch, result.rows);
        if (advanced !== watch) changed = true;
        return advanced;
      });
      return changed ? next : prev;
    });
  }, [loaded, storageFailed, ready, replaying, result, symbol, interval]);

  const options = useMemo(() =>
    [...result.supports.slice(0, 3), ...result.resistances.slice(0, 3)],
    [result.supports, result.resistances]
  );
  const key = (level: AutoChartLevel) => level.kind + ":" + level.price;
  const currentLevel = options.find(l => key(l) === levelKey) ?? options[0] ?? null;
  const active = scenarioWatchesForDisplay(watches, symbol, interval, replaying);
  // A warning belongs to the exact observed market/close; a market switch or
  // a new source candle cannot inherit an unrelated stale-anchor warning.
  const watchContextKey = symbol + ":" + interval + ":" + result.lastCloseTime;
  const warningApplies = anchorWarning === watchContextKey &&
    result.lastCloseTime != null &&
    !isFreshScenarioWatchAnchor(interval, result.lastCloseTime, Date.now());
  const otherCount = replaying ? 0 : watches.length - active.length;

  function create() {
    if (!loaded || storageFailed || !ready || replaying ||
        !currentLevel || result.lastCloseTime == null || watches.length >= LIMIT) return;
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
      setWatches(previous => [watch, ...previous].slice(0, LIMIT));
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
      <div className="v6-watch-title"><BellRing size={16}/><strong>VETO Scenario Watch</strong></div>
      <span>LOCAL / CLOSED BARS</span>
    </header>
    <p>{ru
      ? "Зафиксируй условие на подтверждённом уровне. VETO отметит только новые закрытые свечи, появившиеся после создания наблюдения."
      : "Pin a condition on a confirmed level. Only new closed candles after watch creation can confirm it."}</p>
    <div className="v6-watch-setup">
      <label>{ru ? "Уровень" : "Observed level"}
        <select value={currentLevel ? key(currentLevel) : ""} disabled={!ready || replaying}
          onChange={e => setLevelKey(e.target.value)}>
          {options.length===0 && <option value="">{ru ? "Не найден" : "Unavailable"}</option>}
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
      <button type="button" className="v6-watch-create" onClick={create}
        disabled={!loaded || storageFailed || !ready || replaying ||
          !currentLevel || watches.length>=LIMIT}>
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
          {ru
            ? "Архив наблюдений повреждён или несовместим. Автоматические изменения отключены."
            : "Watch archive corrupted or incompatible. Automatic changes are disabled."}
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
      const audit = w.status === "CONFIRMED" && ready
        ? auditConfirmedScenarioWatch(w, result.rows) : null;
      const matched = options.find(level =>
        level.kind === w.levelKind && Math.abs(level.price - w.threshold) <= .000001);
      return <div className="v6-watch-item" key={w.id}>
        <div className="v6-watch-item-top">
          <span className={"v6-watch-status "+w.status.toLowerCase()}>
            {w.status==="CONFIRMED" ? (ru?"УСЛОВИЕ ВЫПОЛНЕНО":"CONDITION MET") :
              w.status==="DATA_GAP" ? (ru?"РАЗРЫВ ИСТОРИИ":"DATA GAP") :
              (ru?"НАБЛЮДЕНИЕ":"WATCHING")}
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
          <span>{ru?"Непрерывная серия":"Consecutive closes"}</span>
          <b>{w.consecutiveCloses} / {w.confirmationBars}</b>
        </div>
        <small><Clock3 size={12}/>{ru?"Создан после: ":"Created after: "}{stamp(w.anchorCloseTime,ru)}</small>
        {w.status==="CONFIRMED" && w.confirmedAt!=null && <small className="v6-watch-proof">
          <ShieldCheck size={12}/>{ru?"Последняя подтверждающая свеча: ":"Last confirming candle: "}
          {stamp(w.confirmedAt,ru)}
        </small>}
        {audit === "NO_LONGER_MEETS_THRESHOLD" && (
          <p className="v6-watch-caution" role="alert">
            {ru
              ? "Внимание: в текущем источнике одна из подтверждающих свечей больше не удовлетворяет условию. Исторический локальный результат требует повторной проверки."
              : "A previously confirming close no longer meets the condition in the current feed. The local historical result needs review."}
          </p>
        )}
        {audit === "UNAVAILABLE" && (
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
    {otherCount > 0 && <p className="v6-watch-other">
      <Eye size={13}/>{ru ? "Другие инструменты: " : "Other markets: "}{otherCount}.
      {ru ? " Их проверка продолжится, когда откроешь соответствующий график." :
        " They resume checking only when you open their charts."}
    </p>}
    <div className="v6-watch-disclaimer"><ShieldCheck size={15}/>
      <span>{ru ? "Проверка работает только при открытой странице и наличии свежих данных. Никаких фоновых уведомлений, ордеров или серверной гарантии доставки. Выполнение условия — не прибыльная сделка." :
        "Checks run only while the page is open with fresh data. No background notifications, orders, or delivery guarantees. Condition met does not imply a profitable trade."}</span>
    </div>
  </section>;
}
