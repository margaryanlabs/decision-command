import { useEffect, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  BrainCircuit,
  Clock3,
  Save,
  Send,
  ShieldCheck,
  X,
} from "lucide-react";
import type {
  AutoChartInterval,
  AutoChartLevel,
  AutoChartResult,
} from "@/domain/auto-chart-analysis";
import { type ChartAssistantAction, type ChartAnswer } from "@/domain/veto-charts-assistant";
import { VetoChartsMarketRadar } from "./veto-charts-market-radar";
import { VetoChartsDecisionDelta } from "./veto-charts-decision-delta";
import { VetoChartsScenarioWatch } from "./veto-charts-scenario-watch";
import { VetoChartsStructurePanel } from "./veto-charts-structure-panel";
import type { ChartStructure, EvidenceTrendline } from "@/domain/veto-charts-structure";
import { VetoChartsEvidence } from "./veto-charts-evidence";
import {
  answerWorkspaceQuestion,
  validChartAction,
  type ChartUIAction,
  type EvidenceReply,
} from "@/domain/veto-charts-tools";
import {
  buildChartScenarios,
  type ChartContext,
  type ChartScenario,
  type ChartIntelligenceObject,
} from "@/domain/veto-charts-workspace";
import "./veto-charts-intelligence-panel.css";

export type ChartPanelTab =
  "evidence" | "observations" | "structure" | "radar" | "delta" | "ask" | "scenarios" | "memory";
export type ChartStory = {
  id: string;
  label: string;
  title: string;
  explanation: string;
  side: "neutral" | "support" | "resistance";
  level: AutoChartLevel | null;
};
type Tab = ChartPanelTab;
type SavedChart = {
  id: string;
  symbol: string;
  interval: AutoChartInterval;
  capturedAt: number;
  lastClosedAt: number;
  direction: string | null;
  lastPrice: number | null;
  supports: number[];
  resistances: number[];
  note: "LOCAL_ONLY";
};
const KEY = "veto-charts-local-observations-v1";
const SUGGESTIONS = [
  { ru: "Почему здесь поддержка?", en: "Why is this support here?" },
  { ru: "Покажи сопротивление", en: "Show resistance" },
  { ru: "Что может опровергнуть анализ?", en: "What contradicts the analysis?" },
  { ru: "Покажи условные сценарии", en: "Show conditional scenarios" },
  { ru: "Включи Fibonacci", en: "Enable Fibonacci" },
  { ru: "Открой Time Machine", en: "Open Time Machine" },
  { ru: "Что изменилось?", en: "What changed?" },
  { ru: "Следи за уровнем", en: "Watch a level" },
  { ru: "Почему эта трендовая?", en: "Why this trendline?" },
  { ru: "Где BOS или Shift?", en: "Show BOS or structure shift" },
];
const fmt = (value: number | null) =>
  value == null
    ? "—"
    : new Intl.NumberFormat("en-US", {
        maximumFractionDigits: value < 10 ? 4 : value < 100 ? 3 : 2,
      }).format(value);
const date = (value: number, ru: boolean) =>
  new Date(value).toLocaleString(ru ? "ru-RU" : "en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }) + " UTC";

export function VetoChartsIntelligencePanel({
  ru,
  result,
  symbol,
  interval,
  ready,
  selectedId,
  stories,
  onSelectLevel,
  onAction,
  drawerOpen,
  onClose,
  onNavigateSymbol,
  replaying,
  structure,
  selectedLineId,
  onSelectTrendline,
  onShowStructure,
  navigationRequest,
  onTabChange,
  context,
  selectedObject,
  onSelectObject,
  onReplayAt,
  onUIAction,
  onShowScenario,
}: {
  context: ChartContext;
  selectedObject: ChartIntelligenceObject | null;
  onSelectObject: (object: ChartIntelligenceObject) => void;
  onReplayAt: (time: number) => void;
  onUIAction: (action: ChartUIAction) => void;
  onShowScenario: (scenario: ChartScenario) => void;
  ru: boolean;
  result: AutoChartResult;
  symbol: "BTC" | "ETH" | "SOL";
  interval: AutoChartInterval;
  ready: boolean;
  selectedId: string | null;
  stories: ChartStory[];
  structure: ChartStructure;
  selectedLineId: string | null;
  onSelectTrendline: (line: EvidenceTrendline) => void;
  onShowStructure: () => void;
  onSelectLevel: (level: AutoChartLevel | null) => void;
  onAction: (action: ChartAssistantAction) => void;
  drawerOpen: boolean;
  onClose: () => void;
  replaying: boolean;
  navigationRequest: { tab: Tab; nonce: number };
  onTabChange: (tab: Tab) => void;
  onNavigateSymbol: (symbol: "BTC" | "ETH" | "SOL") => void;
}) {
  const [tab, setTab] = useState<Tab>("observations");
  const [input, setInput] = useState("");
  useEffect(() => {
    if (drawerOpen) setTab("ask");
  }, [drawerOpen]);
  useEffect(() => {
    setTab(navigationRequest.tab);
  }, [navigationRequest]);
  const [messages, setMessages] = useState<Array<{ question: string; answer: EvidenceReply }>>([]);
  const [saved, setSaved] = useState<SavedChart[]>([]);
  const [storageReady, setStorageReady] = useState(false);

  useEffect(() => {
    try {
      const data: unknown = JSON.parse(localStorage.getItem(KEY) || "[]");
      if (Array.isArray(data)) {
        setSaved(
          data
            .filter(
              (item: unknown): item is SavedChart =>
                item !== null &&
                typeof item === "object" &&
                "id" in item &&
                typeof item.id === "string" &&
                "symbol" in item &&
                ["BTC", "ETH", "SOL"].includes(String(item.symbol)) &&
                "interval" in item &&
                ["5m", "15m", "1h", "4h", "1d"].includes(String(item.interval)) &&
                "lastPrice" in item &&
                (item.lastPrice === null ||
                  (typeof item.lastPrice === "number" && Number.isFinite(item.lastPrice))) &&
                "capturedAt" in item &&
                typeof item.capturedAt === "number" &&
                Number.isFinite(item.capturedAt) &&
                "lastClosedAt" in item &&
                typeof item.lastClosedAt === "number" &&
                Number.isFinite(item.lastClosedAt) &&
                "note" in item &&
                item.note === "LOCAL_ONLY",
            )
            .slice(0, 12),
        );
      }
    } catch {
      setSaved([]);
    }
    setStorageReady(true);
  }, []);

  const changeTab = (next: Tab) => {
    setTab(next);
    onTabChange(next);
  };
  const runEvidenceAction = (answer: EvidenceReply) => {
    if (answer.contextKey !== context.key || !ready) return;
    if (answer.action && validChartAction(answer.action, context)) {
      onUIAction(answer.action);
      return;
    }
    const action = answer.legacy;
    if (action.action === "show_delta") changeTab("delta");
    else if (action.action === "show_watch" || action.action === "show_scenarios")
      changeTab("scenarios");
    else if (action.action === "show_structure") changeTab("structure");
    else if (action.action) onAction(action.action);
  };
  const submit = (question: string) => {
    const q = question.trim().slice(0, 350);
    if (!q) return;
    const answer = answerWorkspaceQuestion(q, context, ru);
    setMessages((previous) => [...previous.slice(-6), { question: q, answer }]);
    setInput("");
  };

  function saveObservation() {
    if (!ready || result.lastCloseTime == null) return;
    const entry: SavedChart = {
      id: symbol + "-" + interval + "-" + result.lastCloseTime + "-" + Date.now(),
      symbol,
      interval,
      capturedAt: Date.now(),
      lastClosedAt: result.lastCloseTime,
      direction: result.direction,
      lastPrice: result.latestPrice,
      supports: result.supports.map((v) => v.price),
      resistances: result.resistances.map((v) => v.price),
      note: "LOCAL_ONLY",
    };
    const next = [entry, ...saved].slice(0, 12);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
      setSaved(next);
    } catch {
      setStorageReady(false);
    }
  }

  function removeObservation(id: string) {
    const next = saved.filter((record) => record.id !== id);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
      setSaved(next);
    } catch {
      setStorageReady(false);
    }
  }

  const suggestions = ru
    ? ["Обзор", "Структура", "Радар", "Изменения", "Сценарии", "Спросить VETO", "Память"]
    : ["Overview", "Structure", "Radar", "Delta", "Scenarios", "Ask VETO", "Memory"];
  const titles = ru
    ? {
        evidence: "Доказательства объекта",
        observations: "Что действительно важно",
        structure: "Структура рынка",
        radar: "Рынки под наблюдением",
        delta: "Что изменилось",
        ask: "Спроси о графике",
        scenarios: "Условия изменения",
        memory: "Память рынка",
      }
    : {
        evidence: "Object evidence",
        observations: "What matters now",
        structure: "Market structure",
        radar: "Markets in focus",
        delta: "Decision Delta",
        ask: "Interrogate this chart",
        scenarios: "Conditional scenarios",
        memory: "Market memory",
      };
  const questionContextChanged = (answer: EvidenceReply) => answer.contextKey !== context.key;

  return (
    <aside
      id="veto-charts-intelligence-panel"
      data-v9-tab={tab}
      className={
        "v2-rail v3-intelligence v9-intelligence v10-panel" + (drawerOpen ? " v3-drawer-open" : "")
      }
      aria-label="VETO Intelligence"
    >
      {drawerOpen && (
        <button
          className="v3-drawer-close"
          type="button"
          onClick={onClose}
          aria-label={ru ? "Закрыть чат" : "Close assistant"}
        >
          <X size={18} />
        </button>
      )}
      <div
        className="v3-tabs"
        role="tablist"
        aria-label="VETO Intelligence"
        onKeyDown={(event) => {
          if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
          const buttons = Array.from(
            event.currentTarget.querySelectorAll<HTMLButtonElement>("[role=tab]"),
          );
          const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
          const next =
            event.key === "Home"
              ? 0
              : event.key === "End"
                ? buttons.length - 1
                : (at + (event.key === "ArrowRight" ? 1 : -1) + buttons.length) % buttons.length;
          event.preventDefault();
          buttons[next]?.focus();
          buttons[next]?.click();
        }}
      >
        {(["observations", "structure", "scenarios", "evidence", "ask"] as Tab[]).map((name) => (
          <button
            key={name}
            type="button"
            role="tab"
            aria-selected={tab === name}
            onClick={() => changeTab(name)}
          >
            {name === "observations"
              ? ru
                ? "Обзор"
                : "Overview"
              : name === "structure"
                ? ru
                  ? "Структура"
                  : "Structure"
                : name === "scenarios"
                  ? ru
                    ? "Сценарии"
                    : "Scenarios"
                  : name === "evidence"
                    ? "Evidence"
                    : "Ask VETO"}
          </button>
        ))}
      </div>
      <div className="v2-rail-head">
        <div>
          <span>
            VETO /{" "}
            {tab === "ask"
              ? "EVIDENCE ASSISTANT"
              : tab === "radar"
                ? "MARKET RADAR"
                : tab === "structure"
                  ? "STRUCTURE INTELLIGENCE"
                  : tab === "delta"
                    ? "DECISION DELTA"
                    : tab === "scenarios"
                      ? "CONDITIONAL MAP"
                      : tab === "memory"
                        ? "LOCAL OBSERVATIONS"
                        : "OBSERVATION STREAM"}
          </span>
          <h2>{titles[tab]}</h2>
        </div>
        <span className="v2-rail-count">
          {tab === "observations"
            ? String(stories.length).padStart(2, "0")
            : tab === "memory"
              ? String(saved.length).padStart(2, "0")
              : "V10"}
        </span>
      </div>
      {tab === "evidence" && (
        <VetoChartsEvidence
          object={selectedObject}
          ru={ru}
          onReplay={onReplayAt}
          onClose={() => onSelectLevel(null)}
          onAsk={() => changeTab("ask")}
        />
      )}
      {tab === "observations" && (
        <div className="v9-overview-pane">
          <div className="v9-thesis">
            <span>01 / EXECUTIVE SUMMARY</span>
            <strong>
              {!ready
                ? ru
                  ? "Данные не подтверждены"
                  : "Source not verified"
                : result.direction === "UP"
                  ? ru
                    ? "Восходящий уклон"
                    : "Upward market bias"
                  : result.direction === "DOWN"
                    ? ru
                      ? "Нисходящий уклон"
                      : "Downward market bias"
                    : ru
                      ? "Диапазон · ожидание"
                      : "Range · unresolved"}
            </strong>
            <p>
              {!ready
                ? ru
                  ? "Нет свежих подтверждённых свечей. Уровни не подставляются."
                  : "Fresh verified bars unavailable; no levels invented."
                : result.direction === "UP"
                  ? ru
                    ? "EMA20 выше EMA50, 20-свечной импульс положителен. Это наблюдение, не прогноз."
                    : "EMA20 above EMA50, recent impulse positive. Observation, not a forecast."
                  : result.direction === "DOWN"
                    ? ru
                      ? "EMA20 ниже EMA50, 20-свечной импульс отрицателен. Это наблюдение, не прогноз."
                      : "EMA20 below EMA50, recent impulse negative. Observation, not a forecast."
                    : ru
                      ? "EMA и импульс не подтверждают единое направление."
                      : "EMA and momentum do not confirm a single direction."}
            </p>
          </div>
          <div className="v9-paired-levels">
            {(["resistance", "support"] as const).map((kind) => {
              const level = ready
                ? ((kind === "support" ? result.supports[0] : result.resistances[0]) ?? null)
                : null;
              return (
                <button
                  type="button"
                  className="v9-level-card"
                  key={kind}
                  disabled={!level}
                  onClick={() => onSelectLevel(level)}
                >
                  <small>
                    {kind === "support"
                      ? ru
                        ? "ПОДДЕРЖКА"
                        : "SUPPORT"
                      : ru
                        ? "СОПРОТИВЛЕНИЕ"
                        : "RESISTANCE"}
                  </small>
                  <strong>{fmt(level?.price ?? null)}</strong>
                  <span>
                    {level
                      ? ru
                        ? "Показать доказательства ↗"
                        : "Show evidence ↗"
                      : ru
                        ? "Не подтверждено"
                        : "Unconfirmed"}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="v9-context-row">
            <span>
              RSI 14 <b>{ready ? fmt(result.rsi14) : "—"}</b>
            </span>
            <span>
              ATR 14 <b>{ready ? fmt(result.atr14) : "—"}</b>
            </span>
            <span>
              {ru ? "Свечей" : "Bars"} <b>{ready ? result.rows.length : "—"}</b>
            </span>
          </div>
          <div className="v9-panel-actions">
            <button type="button" onClick={() => changeTab("structure")}>
              {ru ? "Структура и BOS" : "Structure & BOS"} ↗
            </button>
            <button type="button" onClick={() => changeTab("scenarios")}>
              {ru ? "Сценарии" : "Scenarios"} ↗
            </button>
          </div>
          <details className="v9-evidence-details">
            <summary>
              {ru ? "Полная лента наблюдений" : "Full observation stream"}{" "}
              <span>{String(stories.length).padStart(2, "0")}</span>
            </summary>
            <div className="v2-stories">
              {!ready && (
                <div className="v2-story-unavailable">
                  <AlertTriangle size={17} />
                  <strong>{ru ? "Анализ недоступен" : "Analysis unavailable"}</strong>
                </div>
              )}
              {stories.map((story) => (
                <button
                  key={story.id}
                  type="button"
                  className={"v2-story v2-story-" + story.side}
                  onClick={() => onSelectLevel(story.level)}
                >
                  <span className="v2-story-meta">{story.label}</span>
                  <strong>{story.title}</strong>
                  <p>{story.explanation}</p>
                  <span className="v2-story-action">{ru ? "ПОДРОБНЕЕ" : "INSPECT"} ↗</span>
                </button>
              ))}
            </div>
          </details>
        </div>
      )}
      {tab === "structure" && (
        <>
          <div className="v9-structure-intro">
            <span>02 / STRUCTURE INTELLIGENCE</span>
            <p>
              {ru
                ? "Подтверждённые точки, трендовые и сломы. Никаких линий без опорных свечей."
                : "Confirmed pivots, trendlines and breaks. No unsupported lines."}
            </p>
          </div>
          <VetoChartsStructurePanel
            ru={ru}
            structure={structure}
            selectedLineId={selectedLineId}
            onShowLine={onSelectTrendline}
            onShowEvents={onShowStructure}
            onSelectEvent={(time) => {
              const object = context.objects.find(
                (o) => (o.type === "BOS" || o.type === "SHIFT_CANDIDATE") && o.confirmedAt === time,
              );
              if (object) onSelectObject(object);
            }}
          />
        </>
      )}
      {tab === "structure" && (
        <details className="v10-swing-list">
          <summary>{ru ? "Опорные swing-свечи" : "Swing evidence candles"}</summary>
          {context.objects
            .filter((o) => o.type === "SWING")
            .map((object) => (
              <button key={object.id} type="button" onClick={() => onSelectObject(object)}>
                {object.geometry.kind === "point" ? object.geometry.label : "Swing"} ·{" "}
                {fmt(object.anchors[0]?.price ?? null)} ↗
              </button>
            ))}
        </details>
      )}
      {tab === "radar" && (
        <VetoChartsMarketRadar
          ru={ru}
          interval={interval}
          activeSymbol={symbol}
          onSelectSymbol={(next) => {
            onNavigateSymbol(next);
            onClose();
          }}
        />
      )}
      {tab === "delta" && (
        <VetoChartsDecisionDelta
          ru={ru}
          result={result}
          interval={interval}
          ready={ready}
          onSelectLevel={onSelectLevel}
        />
      )}
      {tab === "ask" && (
        <>
          <div className="v3-assistant-intro">
            <BrainCircuit size={18} />
            <div>
              <strong>VETO Evidence Assistant</strong>
              <p>
                {ru
                  ? "Контекстные вопросы и команды к графику. Ответы строятся по проверенным данным; свободная LLM пока не подключена."
                  : "Evidence-based chart commands. This is not yet a general-purpose LLM."}
              </p>
            </div>
          </div>
          <div className="v3-ask-prompts">
            {SUGGESTIONS.map((item) => (
              <button type="button" key={item.en} onClick={() => submit(ru ? item.ru : item.en)}>
                {ru ? item.ru : item.en}
                <ArrowUpRight size={12} />
              </button>
            ))}
          </div>
          <div className="v3-transcript" aria-live="polite">
            {messages.length === 0 && (
              <p className="v3-empty-chat">
                {ru
                  ? "Выбери вопрос или введи свой. VETO объяснит и выделит уровни на графике."
                  : "Choose a question or enter one. VETO can explain and highlight chart evidence."}
              </p>
            )}
            {messages.map((item, index) => (
              <div className="v3-turn" key={index}>
                <div className="v3-user-question">{item.question}</div>
                <div className="v3-answer">
                  <span className="v10-answer-label">{ru ? "Вывод" : "Conclusion"}</span>
                  <strong>{item.answer.conclusion}</strong>
                  <span className="v10-answer-label">{ru ? "Доказательства" : "Evidence"}</span>
                  {item.answer.evidence.map((line, i) => (
                    <p key={i}>{line}</p>
                  ))}
                  <span className="v10-answer-label">{ru ? "Ограничения" : "Limits"}</span>
                  <p>{item.answer.limits}</p>
                  <small>{item.answer.tools.join(" → ")}</small>
                  {questionContextChanged(item.answer) && (
                    <div className="v3-old-answer">
                      <AlertTriangle size={12} />
                      {ru
                        ? "Ответ относится к прежнему срезу данных."
                        : "Answer belongs to a previous chart snapshot."}
                    </div>
                  )}
                  {!questionContextChanged(item.answer) &&
                    (item.answer.action || item.answer.legacy.action) && (
                      <button
                        type="button"
                        className="v8-evidence-action"
                        onClick={() => runEvidenceAction(item.answer)}
                        aria-label={ru ? "Показать доказательство" : "Show chart evidence"}
                      >
                        {ru ? "ПОКАЗАТЬ НА ГРАФИКЕ" : "SHOW ON CHART"} <ArrowUpRight size={12} />
                      </button>
                    )}
                  <small>
                    {item.answer.legacy.evidence.symbol} ·{" "}
                    {item.answer.legacy.evidence.interval.toUpperCase()} ·{" "}
                    {item.answer.legacy.evidence.status}
                    {item.answer.legacy.evidence.closedAt &&
                      " · " + date(item.answer.legacy.evidence.closedAt, ru)}
                  </small>
                </div>
              </div>
            ))}
          </div>
          <form
            className="v3-composer"
            onSubmit={(event: FormEvent<HTMLFormElement>) => {
              event.preventDefault();
              submit(input);
            }}
          >
            <input
              aria-label={ru ? "Вопрос о графике" : "Question about the chart"}
              value={input}
              onChange={(event) => setInput(event.target.value)}
              maxLength={350}
              placeholder={ru ? "Спроси VETO о рынке…" : "Ask VETO about this chart…"}
            />
            <button type="submit" disabled={!input.trim()} aria-label={ru ? "Отправить" : "Send"}>
              <Send size={17} />
            </button>
          </form>
        </>
      )}
      {tab === "scenarios" && (
        <>
          <div className="v3-scenario-body">
            <div className="v8-structure-context">
              <span>VETO / {ru ? "СТРУКТУРНЫЕ ДОКАЗАТЕЛЬСТВА" : "STRUCTURE EVIDENCE"}</span>
              <strong>
                {ready && structure.status === "READY"
                  ? structure.latestSwingState
                  : ru
                    ? "История не подтверждена"
                    : "Source unavailable"}
              </strong>
              <p>
                {structure.status === "READY" && structure.events.length > 0
                  ? (ru ? "Последнее событие: " : "Latest event: ") +
                    structure.events.at(-1)!.kind.replaceAll("_", " ") +
                    " · " +
                    date(structure.events.at(-1)!.time, ru) +
                    " · " +
                    (ru ? "закрытие " : "close ") +
                    fmt(structure.events.at(-1)!.close)
                  : ru
                    ? "Подтверждённого BOS / Shift по текущим закрытым свечам нет."
                    : "No confirmed BOS / Shift on the observed closed bars."}
              </p>
              <button
                type="button"
                disabled={!ready || structure.events.length === 0}
                onClick={onShowStructure}
              >
                {ru ? "Показать BOS на графике" : "Highlight BOS evidence"}{" "}
                <ArrowUpRight size={12} />
              </button>
            </div>
            <p>
              {ru
                ? "Условные сценарии. Без выдуманных вероятностей, целей и сигналов."
                : "Conditional theses only. No fabricated probabilities or trade signals."}
            </p>
            {buildChartScenarios(context).map((scenario) => (
              <div className="v3-scenario" key={scenario.id} data-scenario={scenario.category}>
                <div className="v3-scenario-header">
                  <span>
                    {scenario.category === "PRIMARY"
                      ? ru
                        ? "Основной · условный"
                        : "Primary · conditional"
                      : scenario.category === "ALTERNATIVE"
                        ? ru
                          ? "Альтернативный"
                          : "Alternative"
                        : ru
                          ? "Неопределённость / без сделки"
                          : "Uncertain / no-trade"}
                  </span>
                  <strong>{fmt(scenario.threshold)}</strong>
                </div>
                <p>
                  {scenario.threshold == null
                    ? ru
                      ? "Нет направленного подтверждения: ожидать новых закрытых свечей."
                      : "No directional confirmation: wait for further closed bars."
                    : (ru ? "Условие: " : "Trigger: ") +
                      (scenario.direction === "UP"
                        ? ru
                          ? "закрытие выше "
                          : "close above "
                        : ru
                          ? "закрытие ниже "
                          : "close below ") +
                      fmt(scenario.threshold)}
                </p>
                {scenario.threshold != null && (
                  <>
                    <p>
                      {ru
                        ? "Подтверждение: 2 последовательные новые закрытые свечи за границей. Возврат за границу сбрасывает подтверждение."
                        : "Confirmation: 2 consecutive new closed bars beyond the threshold. A close back across it resets confirmation."}
                    </p>
                    <small>
                      {ru
                        ? "Горизонт повторной проверки: 12 закрытых свечей. Это параметр наблюдения, не проверенная доходность."
                        : "Review horizon: 12 closed bars. Observation parameter, not validated performance."}
                    </small>
                  </>
                )}
                <small>
                  {scenario.lifecycle} · {scenario.algorithmVersion} ·{" "}
                  {date(scenario.createdAt, ru)}
                  <br />
                  {ru
                    ? "Расчёт по текущему срезу; сохранённого прогноза и проверенного исхода нет."
                    : "Reconstructed at this snapshot; no previously saved forecast or verified outcome."}
                </small>
                {scenario.objectId && (
                  <button type="button" onClick={() => onShowScenario(scenario)}>
                    {ru ? "Показать условие на графике" : "Show condition on chart"} ↗
                  </button>
                )}
                {scenario.objectId && (
                  <button
                    type="button"
                    onClick={() => {
                      const object = context.objects.find((o) => o.id === scenario.objectId);
                      if (object) onSelectObject(object);
                    }}
                  >
                    {ru ? "Исследовать границу" : "Inspect threshold"} ↗
                  </button>
                )}
              </div>
            ))}
          </div>
        </>
      )}
      <div hidden={tab !== "scenarios"}>
        <VetoChartsScenarioWatch
          ru={ru}
          result={result}
          symbol={symbol}
          interval={interval}
          ready={ready}
          replaying={replaying}
          onSelectLevel={onSelectLevel}
        />
      </div>
      {tab === "memory" && (
        <div className="v3-memory-body">
          <p>
            {ru
              ? "Локальные снимки только в этом браузере. Не серверный журнал прогнозов."
              : "Local snapshots in this browser only. Not a server prediction ledger."}
          </p>
          <button
            className="v3-save-snapshot"
            type="button"
            disabled={!ready || !storageReady}
            onClick={saveObservation}
          >
            <Save size={15} />
            {ru ? "Сохранить наблюдение" : "Save observation"}
          </button>
          {!storageReady && (
            <div className="v3-absence">
              {ru ? "Локальное хранилище недоступно." : "Local storage unavailable."}
            </div>
          )}
          {saved.length === 0 && (
            <div className="v3-absence">
              {ru ? "Нет сохранённых снимков." : "No saved snapshots."}
            </div>
          )}
          {saved.map((item) => (
            <div className="v3-memory-item" key={item.id}>
              <div>
                <span>
                  {item.symbol} · {item.interval.toUpperCase()} ·{" "}
                  {String(item.direction ?? "RANGE")}
                </span>
                <strong>{fmt(item.lastPrice)}</strong>
                <small>
                  {date(item.lastClosedAt, ru)} · {ru ? "Сохранено: " : "Saved: "}
                  {date(item.capturedAt, ru)}
                </small>
              </div>
              <button
                type="button"
                onClick={() => removeObservation(item.id)}
                aria-label={ru ? "Удалить снимок" : "Remove snapshot"}
              >
                <X size={14} />
              </button>
            </div>
          ))}
        </div>
      )}
      <details className="v9-method">
        <summary>{ru ? "Методология и ограничения" : "Methodology & limits"} ↗</summary>
        <div className="v2-rail-bottom">
          <ShieldCheck size={17} />
          <div>
            <strong>EXPLAINABLE · NO HINDSIGHT CLAIMS</strong>
            <p>
              {ru
                ? "VETO не выдумывает рыночные данные. Решения остаются за пользователем."
                : "VETO does not fabricate evidence or automate trade decisions."}
            </p>
          </div>
        </div>
      </details>
    </aside>
  );
}
