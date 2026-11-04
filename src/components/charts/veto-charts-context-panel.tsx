import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import {
  ArrowUpRight,
  BookmarkPlus,
  ChevronRight,
  Clock3,
  MessageSquare,
  Search,
  X,
} from "lucide-react";
import {
  askChartEvidence,
  describeChartObject,
  type EvidenceReply,
} from "@/domain/chart-analyst-tools";
import {
  chartContextKey,
  chartObjectLabel,
  type ChartContext,
  type ChartIntelligenceObject,
  type ChartUIAction,
} from "@/domain/chart-intelligence";
import { buildChartScenarios, type ChartScenario } from "@/domain/chart-scenarios";
import { buildChartEventStudy } from "@/domain/chart-event-study";
import {
  isChartMemoryArchive,
  MAX_CHART_MEMORY_OBSERVATIONS,
  type ChartMemoryObservation,
} from "@/domain/chart-memory";
import { VetoChartsMarketRadar } from "./veto-charts-market-radar";
import { VetoChartsDecisionDelta } from "./veto-charts-decision-delta";
import { VetoChartsScenarioWatch } from "./veto-charts-scenario-watch";
import type { AutoChartLevel } from "@/domain/auto-chart-analysis";
import "./veto-charts-intelligence-panel.css";

export type ContextTab = "overview" | "structure" | "scenarios" | "evidence" | "ask";
export type ChartSpace = "charts" | "radar" | "memory" | "research";
const fmt = (n: number | null | undefined) =>
  n == null || !Number.isFinite(n)
    ? "—"
    : new Intl.NumberFormat("en-US", { maximumFractionDigits: n < 10 ? 4 : 2 }).format(n);
const date = (n: number, ru: boolean) =>
  new Date(n).toLocaleString(ru ? "ru-RU" : "en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }) + " UTC";
const MEMORY_KEY = "veto-charts-local-observations-v1";
export function VetoChartsContextPanel({
  context,
  tab,
  space,
  setTab,
  ru,
  onSelect,
  onAction,
  onNavigateSymbol,
  onSelectLevel,
  onClose,
  open,
  onSpace,
  onAskObject,
  onScenario,
}: {
  context: ChartContext;
  tab: ContextTab;
  space: ChartSpace;
  setTab: (tab: ContextTab) => void;
  ru: boolean;
  onSelect: (id: string) => void;
  onAction: (action: ChartUIAction) => void;
  onNavigateSymbol: (symbol: "BTC" | "ETH" | "SOL") => void;
  onSelectLevel: (level: AutoChartLevel | null) => void;
  onClose: () => void;
  open: boolean;
  onSpace: (space: ChartSpace) => void;
  onAskObject: () => void;
  onScenario: (scenario: ChartScenario) => void;
}) {
  const selected = context.objects.find((o) => o.id === context.selectedObjectId);
  const eventStudy =
    selected && context.result.status === "READY"
      ? buildChartEventStudy(selected, context.result.rows)
      : null;
  const [input, setInput] = useState("");
  const [turns, setTurns] = useState<Array<{ question: string; answer: EvidenceReply }>>([]);
  const [saved, setSaved] = useState<ChartMemoryObservation[]>([]);
  const [storage, setStorage] = useState("loading");
  const panelRef = useRef<HTMLElement>(null);
  const [mobile, setMobile] = useState(false);
  // V12: three user-controlled mobile sheet stops. Never mutate chart context.
  const [sheetSize, setSheetSize] = useState<"peek" | "half" | "full">("half");
  const sheetGesture = useRef<{ pointerId: number; startY: number } | null>(null);
  const handleSwipeConsumedClick = useRef(false);
  const stepSheet = (direction: "up" | "down") => {
    setSheetSize((current) =>
      direction === "up"
        ? current === "peek"
          ? "half"
          : "full"
        : current === "full"
          ? "half"
          : "peek",
    );
  };
  const key = chartContextKey(context);
  const ready = context.result.status === "READY";
  useLayoutEffect(() => {
    const content = panelRef.current?.querySelector(".v10-panel-scroll");
    if (content) content.scrollTop = 0;
  }, [selected?.id, tab, space]);
  useEffect(() => {
    const media = window.matchMedia("(max-width:900px)");
    const update = () => setMobile(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    if (!open || !mobile) return;
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panelRef.current?.querySelector<HTMLButtonElement>(".v10-panel-close")?.focus();
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
      if (event.key === "Tab") {
        const controls = Array.from(
          panelRef.current?.querySelectorAll<HTMLElement>(
            'button:not(:disabled), input:not(:disabled), summary, a[href], [tabindex="0"]',
          ) ?? [],
        ).filter((element) => element.getClientRects().length > 0);
        const first = controls[0],
          last = controls.at(-1);
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("keydown", escape);
      document.body.style.overflow = overflow;
      previous?.focus();
    };
  }, [open, mobile, onClose]);
  useEffect(() => {
    try {
      const data: unknown = JSON.parse(localStorage.getItem(MEMORY_KEY) ?? "[]");
      if (!isChartMemoryArchive(data)) throw new Error("INCOMPATIBLE_CHART_MEMORY");
      setSaved(data);
      setStorage("ready");
    } catch {
      setStorage("failed");
    }
  }, []);
  function save(next: ChartMemoryObservation[]) {
    if (storage !== "ready" || !isChartMemoryArchive(next)) {
      setStorage("failed");
      return;
    }
    try {
      localStorage.setItem(MEMORY_KEY, JSON.stringify(next));
      setSaved(next);
    } catch {
      setStorage("failed");
    }
  }
  function exportRawMemoryBackup() {
    try {
      // A backup must use the unchanged raw string, NOT the filtered in-memory
      // model, so even unsupported future schemas can be recovered by the user.
      const raw = localStorage.getItem(MEMORY_KEY);
      if (raw === null) return;
      const url = URL.createObjectURL(new Blob([raw], { type: "text/plain;charset=utf-8" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = "veto-market-memory-original-" + Date.now() + ".txt";
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setStorage("failed");
    }
  }
  function submit(question: string) {
    const q = question.trim().slice(0, 350);
    if (!q) return;
    setTurns((old) => [
      ...old.slice(-7),
      { question: q, answer: askChartEvidence(q, context, ru) },
    ]);
    setInput("");
  }
  const titles: Record<ContextTab, string> = ru
    ? {
        overview: "Обзор",
        structure: "Структура",
        scenarios: "Сценарии",
        evidence: "Доказательства",
        ask: "Ask VETO",
      }
    : {
        overview: "Overview",
        structure: "Structure",
        scenarios: "Scenarios",
        evidence: "Evidence",
        ask: "Ask VETO",
      };
  const heading =
    space === "charts"
      ? titles[tab]
      : space === "radar"
        ? "Market Radar"
        : space === "memory"
          ? "Market Memory"
          : "Research Lab";
  const row = (object: ChartIntelligenceObject) => (
    <button
      type="button"
      className="v10-object-row"
      key={object.id}
      onClick={() => onSelect(object.id)}
      aria-pressed={selected?.id === object.id}
      data-evidence-row={object.kind}
    >
      <span className={"v10-side-dot " + object.side} />
      <span>
        <strong>{chartObjectLabel(object, ru)}</strong>
        <small>
          {object.state} · {date(object.confirmedAt, ru)}
        </small>
      </span>
      <b>{fmt(object.price)}</b>
      <ChevronRight size={13} />
    </button>
  );
  // A scenario can only cite the already-confirmed objects that define its
  // trigger and opposite invalidation boundary. Neither is outcome evidence.
  const scenarioEvidence = (id: string | null, caption: string) => {
    const object = id ? context.objects.find((o) => o.id === id) : null;
    if (!object || object.confirmedAt > context.asOf) return null;
    return (
      <button
        type="button"
        className="v12-scenario-evidence-link"
        onClick={() => onSelect(object.id)}
        data-scenario-evidence={object.kind}
        data-evidence-id={object.id}
      >
        <span>
          <small>{caption}</small>
          <strong>{chartObjectLabel(object, ru)} · {fmt(object.price)}</strong>
          <small>{date(object.confirmedAt, ru)} · {object.source}</small>
        </span>
        <ChevronRight size={15} aria-hidden="true" />
      </button>
    );
  };
  return (
    <aside
      id="v11-intelligence-inspector"
      role={mobile && open ? "dialog" : undefined}
      aria-modal={mobile && open ? true : undefined}
      ref={panelRef}
      className={"v10-panel" + (open ? " is-open" : "")}
      data-sheet-size={mobile ? sheetSize : undefined}
      aria-label="VETO Intelligence"
      data-context-key={key}
    >
      <header
        className="v10-panel-header"
        onPointerDown={(event) => {
          if (!mobile || (event.target as HTMLElement).closest("button")) return;
          sheetGesture.current = { pointerId: event.pointerId, startY: event.clientY };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerUp={(event) => {
          const gesture = sheetGesture.current;
          sheetGesture.current = null;
          if (!mobile || !gesture || event.pointerId !== gesture.pointerId) return;
          const delta = event.clientY - gesture.startY;
          if (delta < -42) stepSheet("up");
          if (delta > 42) stepSheet("down");
        }}
        onPointerCancel={() => { sheetGesture.current = null; }}
      >
        <span>
          <i /> {ru ? "КОНТЕКСТНЫЙ АНАЛИЗ" : "CONTEXTUAL INTELLIGENCE"}
        </span>
        <button
          type="button"
          className="v12-sheet-handle"
          onPointerDown={(event) => {
            if (!mobile) return;
            handleSwipeConsumedClick.current = false;
            sheetGesture.current = { pointerId: event.pointerId, startY: event.clientY };
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerUp={(event) => {
            const gesture = sheetGesture.current;
            sheetGesture.current = null;
            if (!mobile || !gesture || gesture.pointerId !== event.pointerId) return;
            const delta = event.clientY - gesture.startY;
            if (Math.abs(delta) < 42) return;
            handleSwipeConsumedClick.current = true;
            stepSheet(delta < 0 ? "up" : "down");
          }}
          onPointerCancel={() => {
            sheetGesture.current = null;
            handleSwipeConsumedClick.current = false;
          }}
          onClick={() => {
            if (handleSwipeConsumedClick.current) {
              handleSwipeConsumedClick.current = false;
              return;
            }
            setSheetSize((current) =>
              current === "peek" ? "half" : current === "half" ? "full" : "peek"
            );
          }}
          aria-label={ru ? "Изменить высоту панели" : "Resize analysis sheet"}
          title={ru ? "Изменить высоту панели" : "Resize analysis sheet"}
        ><span aria-hidden="true" /></button>
        <button
          type="button"
          onClick={onClose}
          onPointerDown={(event) => {
            // Keep the composer focused until click commits the close. A blur
            // changes the keyboard inset and can move this target mid-press.
            if (mobile) event.preventDefault();
          }}
          className="v10-panel-close"
          aria-label={ru ? "Вернуться к графику" : "Return to chart"}
        >
          <X size={18} />
        </button>
      </header>
      <div
        className="v10-tabs"
        role="tablist"
        aria-label={ru ? "Анализ графика" : "Chart analysis"}
      >
        {(Object.keys(titles) as ContextTab[]).map((name) => (
          <button
            type="button"
            key={name}
            role="tab"
            id={"v10-tab-" + name}
            aria-controls="v10-context-content"
            tabIndex={name === tab ? 0 : -1}
            aria-selected={space === "charts" && tab === name}
            onClick={() => {
              onSpace("charts");
              setTab(name);
            }}
            onKeyDown={(event) => {
              if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
              event.preventDefault();
              const names = Object.keys(titles) as ContextTab[];
              const index =
                event.key === "Home"
                  ? 0
                  : event.key === "End"
                    ? names.length - 1
                    : (names.indexOf(name) + (event.key === "ArrowRight" ? 1 : names.length - 1)) %
                      names.length;
              onSpace("charts");
              setTab(names[index]!);
              panelRef.current
                ?.querySelector<HTMLButtonElement>("#v10-tab-" + names[index])
                ?.focus();
            }}
          >
            {titles[name]}
          </button>
        ))}
      </div>
      <div className="v10-panel-title">
        <div>
          <small>
            {context.symbol} / USD · {context.interval.toUpperCase()}
          </small>
          <h2>{heading}</h2>
        </div>
        <span className={"v10-status " + context.result.status.toLowerCase()}>
          {context.result.status}
        </span>
      </div>
      <div
        className="v10-panel-scroll"
        id="v10-context-content"
        role={space === "charts" ? "tabpanel" : "region"}
        aria-labelledby={"v10-tab-" + tab}
      >
        {space === "radar" && (
          <VetoChartsMarketRadar
            ru={ru}
            interval={context.interval}
            activeSymbol={context.symbol}
            onSelectSymbol={onNavigateSymbol}
          />
        )}
        {space === "research" && (
          <>
            <p className="v10-note">
              {ru
                ? "Сравнение исторических реконструкций. Сохранённые прогнозы и проверенная доходность здесь не заявляются."
                : "Compare historical reconstructions. These are not stored forecasts or verified returns."}
            </p>
            <VetoChartsDecisionDelta
              ru={ru}
              result={context.result}
              interval={context.interval}
              ready={ready}
              onSelectLevel={onSelectLevel}
            />
          </>
        )}
        {space === "memory" && (
          <div className="v10-memory">
            <p className="v10-note">
              {ru
                ? "Локальные наблюдения этого браузера. Это не серверный журнал гипотез. Снимок Replay — историческая реконструкция."
                : "Browser-local observations, not a server hypothesis ledger. A replay snapshot is a historical reconstruction."}
            </p>
            <button
              type="button"
              className="v10-action"
              disabled={!ready || storage !== "ready" || context.replaying}
              onClick={() => {
                if (context.replaying || !ready || storage !== "ready") return;
                const capturedAt = Date.now();
                save(
                  [
                    {
                      id: key + ":" + capturedAt + ":" + crypto.randomUUID(),
                      symbol: context.symbol,
                      interval: context.interval,
                      lastClosedAt: context.result.lastCloseTime!,
                      lastPrice: context.result.latestPrice,
                      capturedAt,
                      note: "LOCAL_ONLY" as const,
                      direction: context.result.direction,
                      supports: context.result.supports.map((l) => l.price),
                      resistances: context.result.resistances.map((l) => l.price),
                    },
                    ...saved,
                  ].slice(0, MAX_CHART_MEMORY_OBSERVATIONS),
                );
              }}
            >
              <BookmarkPlus size={15} />
              {ru ? "Сохранить наблюдение" : "Save observation"}
            </button>
            {context.replaying && (
              <p className="v10-note" role="status">
                {ru
                  ? "Replay — реконструкция прошлого, а не наблюдение, записанное тогда. Вернитесь к текущему срезу, чтобы сохранить новое наблюдение."
                  : "Replay reconstructs the past; it was not recorded then. Return to the current slice to save a new observation."}
              </p>
            )}
            {storage === "failed" && (
              <div className="v10-memory-recovery">
                <p role="alert">
                  {ru
                    ? "Локальный архив недоступен или содержит несовместимые записи. Автоматическое изменение отключено; имеющиеся записи не перезаписываются."
                    : "Browser archive is unavailable or contains incompatible records. Automatic changes are disabled; existing records will not be overwritten."}
                </p>
                <button type="button" className="v10-action" onClick={exportRawMemoryBackup}>
                  {ru ? "Скачать исходный архив" : "Download original archive"}
                </button>
              </div>
            )}
            {saved.length === 0 && (
              <p className="v10-note">
                {ru ? "Сохранённых наблюдений пока нет." : "No saved observations yet."}
              </p>
            )}
            {saved.map((s) => (
              <article key={s.id}>
                <header>
                  <b>
                    {s.symbol} · {s.interval.toUpperCase()}
                  </b>
                  <button
                    type="button"
                    aria-label={ru ? "Удалить наблюдение" : "Remove observation"}
                    disabled={storage !== "ready"}
                    onClick={() => save(saved.filter((x) => x.id !== s.id))}
                  >
                    <X size={14} />
                  </button>
                </header>
                <strong>{fmt(s.lastPrice)}</strong>
                <small>
                  {ru ? "Свеча: " : "Market candle: "}
                  {date(s.lastClosedAt, ru)}
                </small>
                <small>
                  {ru ? "Сохранено: " : "Saved: "}
                  {date(s.capturedAt, ru)}
                </small>
              </article>
            ))}
          </div>
        )}
        {space === "charts" && tab === "overview" && (
          <>
            <div className="v10-thesis">
              <span>{ru ? "ПОДТВЕРЖДЁННЫЙ КОНТЕКСТ" : "CONFIRMED CONTEXT"}</span>
              <h3>
                {!ready
                  ? ru
                    ? "Ожидаем данные"
                    : "Awaiting data"
                  : context.result.direction === "UP"
                    ? ru
                      ? "Восходящий уклон"
                      : "Upward bias"
                    : context.result.direction === "DOWN"
                      ? ru
                        ? "Нисходящий уклон"
                        : "Downward bias"
                      : ru
                        ? "Диапазон · неопределённость"
                        : "Range · unresolved"}
              </h3>
              <p>
                {!ready
                  ? ru
                    ? "Свежего непрерывного среза недостаточно для аналитики."
                    : "A fresh contiguous slice is required for analysis."
                  : context.result.direction === "RANGE"
                    ? ru
                      ? "Средние и движение за 20 свечей не подтверждают единое направление."
                      : "Moving averages and the 20-bar move do not confirm one direction."
                    : ru
                      ? "Направление EMA20 / EMA50 согласуется с движением за 20 закрытых свечей. Это описание наблюдений."
                      : "EMA20 / EMA50 agrees with the 20-closed-bar move. This describes observations."}
              </p>
            </div>
            <dl className="v10-context-metrics">
              <div>
                <dt>RSI 14</dt>
                <dd>{ready ? fmt(context.result.rsi14) : "—"}</dd>
              </div>
              <div>
                <dt>ATR 14</dt>
                <dd>{ready ? fmt(context.result.atr14) : "—"}</dd>
              </div>
              <div>
                <dt>{ru ? "Свечи" : "Bars"}</dt>
                <dd>{context.result.rows.length}</dd>
              </div>
            </dl>
            <div className="v10-section-label">
              {ru ? "БЛИЖАЙШИЕ ГРАНИЦЫ" : "NEAREST BOUNDARIES"}
            </div>
            {(["resistance_zone", "support_zone"] as const).map((kind) => {
              const obj = context.objects
                .filter((o) => o.kind === kind)
                .sort(
                  (a, b) =>
                    Math.abs(a.price - context.result.latestPrice!) -
                    Math.abs(b.price - context.result.latestPrice!),
                )[0];
              return obj ? row(obj) : null;
            })}
            <div className="v10-section-label">{ru ? "ПОСЛЕДНЕЕ СОБЫТИЕ" : "LATEST EVENT"}</div>
            {context.objects
              .filter((o) => o.kind === "structure_event")
              .sort((a, b) => b.confirmedAt - a.confirmedAt)
              .slice(0, 1)
              .map(row)}
            {!context.objects.some((o) => o.kind === "structure_event") && (
              <p className="v10-note">
                {ru
                  ? "Подтверждённый BOS в доступном срезе не найден."
                  : "No confirmed BOS found in this slice."}
              </p>
            )}
            <button type="button" className="v10-action" onClick={() => setTab("ask")}>
              <MessageSquare size={15} />
              {ru ? "Исследовать с VETO" : "Explore with VETO"}
              <ArrowUpRight size={14} />
            </button>
          </>
        )}
        {space === "charts" && tab === "structure" && (
          <>
            <p className="v10-note">
              {ru
                ? "Нажмите на построение: график и Inspector используют один объект и одни опоры."
                : "Select a construction: the canvas and Inspector share the same object and anchors."}
            </p>
            <div className="v10-section-label">{ru ? "ТРЕНДОВЫЕ" : "TRENDLINES"}</div>
            {context.objects.filter((o) => o.kind === "trendline").map(row)}
            <div className="v10-section-label">BOS / SHIFT?</div>
            {context.objects
              .filter((o) => o.kind === "structure_event")
              .sort((a, b) => b.confirmedAt - a.confirmedAt)
              .map(row)}
            <div className="v10-section-label">HH / HL / LH / LL</div>
            {context.objects
              .filter((o) => o.kind === "swing")
              .sort((a, b) => b.confirmedAt - a.confirmedAt)
              .slice(0, 12)
              .map(row)}
            {!context.objects.length && (
              <p className="v10-note">
                {ru ? "Подтверждённые объекты отсутствуют." : "No confirmed objects available."}
              </p>
            )}
          </>
        )}
        {space === "charts" &&
          tab === "evidence" &&
          (selected ? (
            <>
              <div className="v10-evidence-hero" data-evidence-passport={selected.id}>
                <span>{selected.kind.toUpperCase()}</span>
                <h3>{chartObjectLabel(selected, ru)}</h3>
                <strong>{fmt(selected.price)}</strong>
                <small>{selected.state}</small>
              </div>
              <dl className="v11-passport-summary">
                <div>
                  <dt>{ru ? "ПОДТВЕРЖДЕНИЕ" : "CONFIRMATION"}</dt>
                  <dd>{date(selected.confirmedAt, ru)}</dd>
                </div>
                <div>
                  <dt>{ru ? "ИСТОЧНИК" : "SOURCE"}</dt>
                  <dd>{selected.source}</dd>
                </div>
              </dl>
              <p className="v10-note">{describeChartObject(selected, ru).conclusion}</p>
              {selected.kind === "structure_event" && selected.anchors.length === 2 && (
                <section
                  className="v10-structure-proof"
                  data-structure-proof={selected.state}
                  aria-label={ru ? "Доказательство события структуры" : "Structure-event evidence"}
                >
                  <div className="v10-structure-proof-step">
                    <span>01 · {ru ? "ПОДТВЕРЖДЁННЫЙ SWING" : "CONFIRMED SWING"}</span>
                    <strong>{fmt(selected.anchors[0]!.price)}</strong>
                    <small>
                      {ru ? "Опора известна с " : "Pivot known since "}
                      {date(selected.anchors[0]!.confirmedAt, ru)}
                    </small>
                  </div>
                  <div className="v10-structure-proof-step">
                    <span>02 · {ru ? "ЗАКРЫТИЕ ЗА ГРАНИЦЕЙ" : "CLOSE BEYOND BOUNDARY"}</span>
                    <strong>{fmt(selected.anchors[1]!.price)}</strong>
                    <small>{date(selected.confirmedAt, ru)}</small>
                  </div>
                  <p>
                    {selected.state === "CANDIDATE"
                      ? ru
                        ? "SHIFT? означает кандидата на изменение структуры, а не подтверждённый разворот."
                        : "SHIFT? is a candidate structure change, not a confirmed reversal."
                      : ru
                        ? "BOS — наблюдаемое закрытие за ранее подтверждённым swing, а не прогноз продолжения."
                        : "BOS is an observed close beyond a previously confirmed swing, not a continuation forecast."}
                  </p>
                  {eventStudy && (
                    <div
                      className="v10-structure-study-actions"
                      role="group"
                      aria-label={
                        ru ? "Исследовать BOS/SHIFT исторически" : "Examine BOS/SHIFT in replay"
                      }
                    >
                      <button
                        type="button"
                        onClick={() =>
                          onAction({
                            type: "event_study",
                            objectId: selected.id,
                            phase: "before",
                            contextKey: key,
                          })
                        }
                      >
                        <Clock3 size={13} />
                        {ru ? "До события" : "Before event"}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onAction({
                            type: "event_study",
                            objectId: selected.id,
                            phase: "at",
                            contextKey: key,
                          })
                        }
                      >
                        <Clock3 size={13} />
                        {ru ? "На подтверждении" : "At confirmation"}
                      </button>
                    </div>
                  )}
                  {!eventStudy && (
                    <small
                      className="v10-structure-study-unavailable"
                      data-event-study-status="UNAVAILABLE"
                    >
                      {ru
                        ? "Историческое сравнение недоступно: подтверждение опоры, непрерывность свечей или достаточная история не проверены. VETO не подставляет отсутствующие данные."
                        : "Historical comparison unavailable: pivot confirmation, adjacent bars or sufficient history are unverified. VETO does not fill missing evidence."}
                    </small>
                  )}
                </section>
              )}
              <div className="v10-section-label">{ru ? "РЕАЛЬНЫЕ ОПОРЫ" : "OBSERVED ANCHORS"}</div>
              {selected.anchors.map((a, i) => (
                <button
                  type="button"
                  className="v10-anchor-row"
                  key={a.time}
                  onClick={() => onAction({ type: "replay", time: a.confirmedAt, contextKey: key })}
                >
                  <b>{String.fromCharCode(65 + i)}</b>
                  <span>
                    <strong>{fmt(a.price)}</strong>
                    <small>{date(a.time, ru)}</small>
                    <small>
                      {ru ? "Подтверждена: " : "Confirmed: "}
                      {date(a.confirmedAt, ru)}
                    </small>
                  </span>
                  <Clock3 size={14} />
                </button>
              ))}
              <div className="v10-section-label">
                {ru ? "ПРАВИЛО НАРУШЕНИЯ" : "INVALIDATION RULE"}
              </div>
              <p className="v10-note">{describeChartObject(selected, ru).invalidation}</p>
              <div className="v10-evidence-actions">
                <button
                  type="button"
                  className="v10-action"
                  onClick={() =>
                    onAction({ type: "replay", time: selected.confirmedAt, contextKey: key })
                  }
                >
                  <Clock3 size={14} />
                  {ru ? "К моменту формирования" : "Replay formation"}
                </button>
                <button type="button" className="v10-action" onClick={onAskObject}>
                  <MessageSquare size={14} />
                  {ru ? "Спросить об объекте" : "Ask about object"}
                </button>
              </div>
              <details className="v10-provenance">
                <summary>{ru ? "Источник и метод расчёта" : "Source & calculation"}</summary>
                <dl>
                  <dt>ID</dt>
                  <dd>{selected.id}</dd>
                  <dt>{ru ? "Источник" : "Source"}</dt>
                  <dd>{selected.source}</dd>
                  <dt>{ru ? "Временной срез" : "As of"}</dt>
                  <dd>{date(selected.asOf, ru)}</dd>
                  <dt>{ru ? "Алгоритм" : "Algorithm"}</dt>
                  <dd>
                    {selected.algorithm}
                    <br />
                    {selected.algorithmVersion}
                    <br />
                    {Object.entries(selected.parameters).map(([name, value]) => (
                      <span key={name}>
                        {name}: {typeof value === "number" ? fmt(value) : value}
                        <br />
                      </span>
                    ))}
                  </dd>
                  <dt>{ru ? "Выбор для отображения" : "Display salience"}</dt>
                  <dd>
                    {ru
                      ? "Актуальность, число опор, структура, близость к цене, качество. Это не вероятность исхода."
                      : "Recency, anchor count, structure, proximity and quality. Not an outcome probability."}
                  </dd>
                </dl>
              </details>
              <p className="v10-note">{describeChartObject(selected, ru).limitation}</p>
            </>
          ) : (
            <div className="v10-panel-empty">
              <Search size={25} />
              <h3>{ru ? "Выберите линию или зону" : "Select a line or zone"}</h3>
              <p>
                {ru
                  ? "Нажмите на объект графика или выберите его в разделе «Структура»."
                  : "Click a chart object or choose one under Structure."}
              </p>
            </div>
          ))}
        {space === "charts" && tab === "scenarios" && (
          <>
            <p className="v10-note">
              {ru
                ? "Условные гипотезы текущего среза. Подтверждение возможно только на будущих закрытых свечах."
                : "Conditional hypotheses for this slice. Confirmation requires future closed candles."}
            </p>
            {buildChartScenarios(context).map((s, index) => (
              <article
                className={"v10-scenario " + (s.category === "UNCERTAIN" ? "uncertain" : "")}
                key={s.id}
              >
                <span className="v12-scenario-kicker">
                  {ru ? "СЦЕНАРИЙ " : "SCENARIO "}{String(index + 1).padStart(2, "0")} ·{" "}
                  {s.category === "PRIMARY"
                    ? ru
                      ? "ОСНОВНОЙ · УСЛОВНЫЙ"
                      : "PRIMARY · CONDITIONAL"
                    : s.category === "ALTERNATIVE"
                      ? ru
                        ? "АЛЬТЕРНАТИВНЫЙ · УСЛОВНЫЙ"
                        : "ALTERNATIVE · CONDITIONAL"
                      : ru
                        ? "НЕОПРЕДЕЛЁННОСТЬ / NO-TRADE"
                        : "UNCERTAIN / NO-TRADE"}
                </span>
                <h3>
                  {s.trigger != null
                    ? (s.direction === "ABOVE"
                        ? ru
                          ? "Закрепление выше "
                          : "Acceptance above "
                        : ru
                          ? "Закрепление ниже "
                          : "Acceptance below ") + fmt(s.trigger)
                    : ru
                      ? "Нет подтверждённого действия"
                      : "No confirmed action"}
                </h3>
                <div className="v12-scenario-essentials">
                  <span>{s.trigger == null
                    ? ru ? "НЕТ ПОДТВЕРЖДЁННОГО СИГНАЛА" : "NO CONFIRMED SIGNAL"
                    : ru ? "2 закрытия для подтверждения" : "2 closes to confirm"}</span>
                  <span>{s.trigger == null ? (ru ? "Ожидание данных" : "Awaiting evidence")
                    : (ru ? "Проверка: 12 свечей" : "Review: 12 bars")}</span>
                </div>
                <details className="v12-scenario-details">
                  <summary>{ru ? "Условия и ограничения" : "Conditions and limitations"}</summary>
                <p>
                  {s.trigger != null
                    ? ru
                      ? "Триггер: первое будущее закрытие за границей. Подтверждение: два последовательных закрытия. Горизонт проверки: 12 свечей."
                      : "Trigger: first future close beyond the boundary. Confirmation: two consecutive closes. Review horizon: 12 bars."
                    : ru
                      ? "Дождаться новых доказательств. Текущий анализ не разрешает сделку."
                      : "Wait for new evidence. Current analysis does not authorize a trade."}
                </p>
                {s.trigger != null && (
                  <p>
                    {ru ? "Инвалидация: " : "Invalidation: "}
                    {s.invalidation == null
                      ? ru
                        ? "Противоположная граница не подтверждена; гипотеза неполная."
                        : "Opposing boundary unconfirmed; hypothesis is incomplete."
                      : (s.direction === "ABOVE"
                          ? ru
                            ? "закрытие ниже "
                            : "close below "
                          : ru
                            ? "закрытие выше "
                            : "close above ") + fmt(s.invalidation)}
                  </p>
                )}
                {s.evidenceObjectId && (
                  <div className="v12-scenario-evidence">
                    <div className="v12-scenario-evidence-heading">
                      {ru ? "Факты, определяющие границы" : "Observed boundary evidence"}
                    </div>
                    {scenarioEvidence(
                      s.evidenceObjectId,
                      ru ? "ОСНОВАНИЕ УСЛОВИЯ" : "CONDITION BOUNDARY",
                    )}
                    {s.opposingEvidenceObjectId
                      ? scenarioEvidence(
                          s.opposingEvidenceObjectId,
                          ru ? "ПРОТИВОПОЛОЖНАЯ ГРАНИЦА" : "OPPOSITE BOUNDARY",
                        )
                      : (
                        <p className="v12-scenario-no-opposition">
                          {ru
                            ? "Противоположная подтверждённая зона отсутствует. Инвалидация не установлена."
                            : "No confirmed opposite zone; invalidation boundary unavailable."}
                        </p>
                      )}
                    <p className="v12-scenario-evidence-caution">
                      {ru
                        ? "Это наблюдаемые уровни, не доказательство будущего исхода."
                        : "Observed levels, not evidence of a future outcome."}
                    </p>
                  </div>
                )}
                <small>
                  {s.state} · {date(s.createdAt, ru)} · {s.algorithmVersion}
                </small>
                </details>
                {s.evidenceObjectId && (
                  <button type="button" onClick={() => onScenario(s)}>
                    {ru ? "Показать условие на графике" : "Show chart condition"}
                    <ArrowUpRight size={13} />
                  </button>
                )}
                {s.evidenceObjectId && (
                  <button type="button" onClick={() => onSelect(s.evidenceObjectId!)}>
                    {ru ? "Доказательства границы" : "Boundary evidence"}
                    <ArrowUpRight size={13} />
                  </button>
                )}
              </article>
            ))}
          </>
        )}
        {/* Watches stay mounted while the workspace is open so new verified
            closed bars can be evaluated even when the user reads Evidence,
            Overview or Ask VETO. Do not claim background/server monitoring. */}
        <div
          hidden={space !== "charts" || tab !== "scenarios"}
          style={{ display: space === "charts" && tab === "scenarios" ? undefined : "none" }}
        >
          <VetoChartsScenarioWatch
            ru={ru}
            result={context.result}
            symbol={context.symbol}
            interval={context.interval}
            ready={ready}
            replaying={context.replaying}
            onSelectLevel={onSelectLevel}
          />
        </div>
        {space === "charts" && tab === "ask" && (
          <>
            <div className="v10-assistant-mode">
              <span /> Evidence Assistant{" "}
              <small>
                {ru ? "Режим правил · LLM не подключена" : "Rule-based mode · LLM not connected"}
              </small>
            </div>
            {selected && (
              <button
                type="button"
                className="v10-selected-context"
                onClick={() => setTab("evidence")}
              >
                {ru ? "Контекст: " : "Context: "}
                {chartObjectLabel(selected, ru)}
                <ArrowUpRight size={12} />
              </button>
            )}
            <div className="v10-prompts">
              {(ru
                ? [
                    "Почему это построение?",
                    "Где BOS?",
                    "Что может опровергнуть анализ?",
                    "Включи Fibonacci",
                    "Открой Replay",
                  ]
                : [
                    "Why this construction?",
                    "Show BOS",
                    "What contradicts the analysis?",
                    "Enable Fibonacci",
                    "Open replay",
                  ]
              ).map((q) => (
                <button type="button" key={q} onClick={() => submit(q)}>
                  {q}
                </button>
              ))}
            </div>
            <div className="v10-transcript" aria-live="polite">
              {turns.length === 0 && (
                <p className="v10-note">
                  {ru
                    ? "Ответ использует текущий актив, таймфрейм, срез и выбранный объект. Действия применяются только после нажатия."
                    : "Answers use this asset, timeframe, slice and selected object. Actions require a click."}
                </p>
              )}
              {turns.map((turn, i) => (
                <article key={i}>
                  <div className="v10-question">{turn.question}</div>
                  <strong>{turn.answer.conclusion}</strong>
                  <h4>{ru ? "Доказательства" : "Evidence"}</h4>
                  {turn.answer.evidence.map((line, j) => (
                    <p key={j}>{line}</p>
                  ))}
                  <h4>{ru ? "Ограничения" : "Limitations"}</h4>
                  <p>{turn.answer.limitations}</p>
                  {turn.answer.evidenceIds.map((id) => (
                    <button
                      type="button"
                      className="v10-citation"
                      disabled={turn.answer.contextKey !== key || !ready}
                      key={id}
                      onClick={() => onSelect(id)}
                    >
                      {ru ? "Источник: " : "Evidence: "}
                      {context.objects.find((o) => o.id === id)
                        ? chartObjectLabel(
                            context.objects.find((o) => o.id === id)!,
                            ru,
                          )
                        : id}
                      <ArrowUpRight size={11} />
                    </button>
                  ))}
                  {turn.answer.contextKey !== key || !ready ? (
                    <small className="v10-stale-answer">
                      {ru
                        ? "Предыдущий срез; действия отключены."
                        : "Previous slice; actions disabled."}
                    </small>
                  ) : (
                    turn.answer.action && (
                      <button
                        type="button"
                        className="v10-action"
                        onClick={() => onAction(turn.answer.action!)}
                      >
                        {ru ? "Выполнить действие на графике" : "Apply chart action"}
                        <ArrowUpRight size={12} />
                      </button>
                    )
                  )}
                  <small>
                    {turn.answer.snapshot.symbol} · {turn.answer.snapshot.interval} ·{" "}
                    {date(turn.answer.snapshot.asOf, ru)} · {turn.answer.tool}
                  </small>
                </article>
              ))}
            </div>
            <form
              className="v10-composer"
              onSubmit={(event: FormEvent) => {
                event.preventDefault();
                submit(input);
              }}
            >
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                maxLength={350}
                aria-label={ru ? "Вопрос о графике" : "Question about chart"}
                placeholder={ru ? "Спросить о графике…" : "Ask about the chart…"}
              />
              <button type="submit" disabled={!input.trim()} aria-label={ru ? "Отправить" : "Send"}>
                <ArrowUpRight size={19} />
              </button>
            </form>
          </>
        )}
      </div>
      <footer className="v10-panel-footer">
        <span>
          {context.replaying
            ? ru
              ? "ИСТОРИЧЕСКАЯ РЕКОНСТРУКЦИЯ"
              : "HISTORICAL RECONSTRUCTION"
            : ru
              ? "ПОСЛЕДНЯЯ ЗАКРЫТАЯ СВЕЧА"
              : "LAST CLOSED CANDLE"}
        </span>
        <small>{context.result.lastCloseTime ? date(context.result.lastCloseTime, ru) : "—"}</small>
      </footer>
    </aside>
  );
}
