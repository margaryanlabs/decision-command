import { formatVetoPrice } from "@/domain/veto-price-format";
import { useEffect, useId, useRef, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpRight, ChevronDown, ClipboardCheck, Crosshair, GitBranch, RotateCcw, ShieldCheck, X } from "lucide-react";
import type { ChartContext } from "@/domain/chart-intelligence";
import type { ChartScenario } from "@/domain/chart-scenarios";
import { buildScenarioResearch } from "@/domain/chart-scenario-research";
import { explainV96Scenario } from "@/domain/veto-charts-v96-scenario-explanation";
import { buildV98ScenarioNavigation } from "@/domain/veto-charts-v98-scenario-navigation";
import { buildV99ScenarioDistance } from "@/domain/veto-charts-v99-scenario-distance";

type Props = {
  scenario: ChartScenario;
  context: ChartContext;
  ru: boolean;
  onDismiss: () => void;
  onOpenScenarios: () => void;
  onOpenEvidence: (objectId: string) => void;
  onFocusEvidence: (objectId: string) => void;
  onSelectScenario: (scenario: ChartScenario) => void;
  selectedEvidenceId: string | null;
  chartShowingHistorical: boolean;
  professionalPreview?: boolean;
  onReturnToLatest: () => void;
};
const price = formatVetoPrice;

/** Read-only bridge between the exact selected scenario revision and chart.
 * Does not start a Watch, place an order, or synthesize a new condition. */
export function VetoChartsV97ScenarioFocus({
  scenario, context, ru, onDismiss, onOpenScenarios, onOpenEvidence,
  onFocusEvidence, onSelectScenario, selectedEvidenceId,
  chartShowingHistorical, onReturnToLatest, professionalPreview = false,
}: Props) {
  const item = buildScenarioResearch(context).find(
    record => record.scenario?.id === scenario.id &&
      record.scenario.contextKey === scenario.contextKey,
  );
  const explanation = item ? explainV96Scenario(item, context, ru) : null;
  const verified = explanation?.status === "SOURCE_BACKED";
  const navigation = buildV98ScenarioNavigation(context, scenario);
  const distance = buildV99ScenarioDistance(context, scenario);
  const displayDirection = scenario.direction === "ABOVE"
    ? (ru ? "ВЫШЕ" : "ABOVE")
    : (ru ? "НИЖЕ" : "BELOW");
  const evidenceObject = verified
    ? explanation.evidence.find(object => object.id === scenario.evidenceObjectId) : undefined;
  const sourceHighlighted = !!evidenceObject && selectedEvidenceId === evidenceObject.id;
  const [mobile, setMobile] = useState(() =>
    typeof window !== "undefined" && window.matchMedia("(max-width:900px)").matches);
  const compactAvailable = mobile || professionalPreview;
  const [expanded, setExpanded] = useState(false);
  const detailId = useId();
  const expandButtonRef = useRef<HTMLButtonElement>(null);
  const collapseButtonRef = useRef<HTMLButtonElement>(null);
  const focusAfterToggleRef = useRef(false);
  const toggleExpanded = (value: boolean) => {
    focusAfterToggleRef.current = true;
    setExpanded(value);
  };
  // After the triggering button unmounts, restore keyboard focus to its
  // replacement. Never steal focus from candle gestures or market updates.
  useEffect(() => {
    if (!focusAfterToggleRef.current) return;
    focusAfterToggleRef.current = false;
    if (!compactAvailable) return;
    (expanded ? collapseButtonRef.current : expandButtonRef.current)
      ?.focus({ preventScroll: true });
  }, [expanded, compactAvailable]);

  // Use responsive state rather than CSS-only hiding: hidden expanded
  // controls must be removed from keyboard navigation on small screens.
  useEffect(() => {
    const query = window.matchMedia("(max-width:900px)");
    const update = () => setMobile(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return (
    <section
      className="v97-scenario-focus"
      aria-label={ru ? "Выбранное условие на графике" : "Selected chart condition"}
      data-v97-scenario-focus
      data-v97-proof={verified ? "SOURCE_BACKED" : "UNAVAILABLE"}
      data-v97-context={context.replaying ? "REPLAY" : "OBSERVED"}
      data-v100-density={compactAvailable && !expanded ? "compact" : "full"}
      data-v104-chart-view={chartShowingHistorical ? "historical" : "latest"}
    >
      {compactAvailable && !expanded && (
        <div className="v100-scenario-compact" data-v100-compact-bar
          aria-label={ru ? "Краткий обзор условия" : "Condensed scenario"}>
          <div className="v100-compact-summary">
            <span>{professionalPreview ? "VETO / SCENARIO" : "VETO / SCENARIO · V104"} · {context.symbol} {context.interval.toUpperCase()}</span>
            {verified && scenario.trigger != null ? (
              <strong>
                {scenario.direction === "ABOVE" ? "↑" : "↓"} {price(scenario.trigger)}
                <small>{ru ? "УСЛОВИЕ" : "CONDITION"}</small>
              </strong>
            ) : <strong>{ru ? "ДАННЫЕ НЕ ПОДТВЕРЖДЕНЫ" : "DATA UNVERIFIED"}</strong>}
            <p>
              {distance.status === "OBSERVED" && verified
                ? (ru ? "Закр. " : "Close ") + price(distance.lastClosedPrice) +
                  " · Δ " + distance.percentFromBoundary.toFixed(2) + "%"
                : (ru ? "Нет проверенного закрытия" : "No verified close")}
              <small>{ru ? "Не сигнал. Будущие закрытия не проверены." :
                "Not a signal. Future closes unverified."}</small>
            </p>
          </div>
          <div className="v100-compact-controls">
            <button type="button" disabled={!evidenceObject}
              aria-pressed={sourceHighlighted}
              onClick={() => { if (evidenceObject) onFocusEvidence(evidenceObject.id); }}
              aria-label={ru ? "Выделить исходный уровень на графике" : "Highlight source level on chart"}
              title={ru ? "Показать уровень" : "Highlight level"}>
              <Crosshair size={17} aria-hidden="true"/>
            </button>
            <button ref={expandButtonRef} type="button" onClick={() => toggleExpanded(true)}
              aria-expanded={false} aria-controls={detailId}
              aria-label={ru ? "Развернуть подробности сценария" : "Expand scenario details"}
              title={ru ? "Подробности" : "Details"}>
              <ChevronDown size={18} aria-hidden="true"/>
            </button>
            <button type="button" onClick={onDismiss}
              aria-label={ru ? "Убрать условие с графика" : "Dismiss chart condition"}
              title={ru ? "Убрать" : "Dismiss"}>
              <X size={18} aria-hidden="true"/>
            </button>
          </div>
          {verified && navigation.options.length > 1 && (
            <div className="v100-compact-switch" role="group"
              aria-label={ru ? "Быстрое переключение проверенных условий" : "Switch verified conditions"}>
              {navigation.options.map(option => (
                <button type="button" key={option.id}
                  aria-pressed={option.id === scenario.id}
                  onClick={() => { if (option.id !== scenario.id) onSelectScenario(option); }}>
                  {option.direction === "ABOVE"
                    ? <ArrowUp size={14} aria-hidden="true"/>
                    : <ArrowDown size={14} aria-hidden="true"/>}
                  {option.direction === "ABOVE"
                    ? (ru ? "Выше" : "Above")
                    : (ru ? "Ниже" : "Below")}
                  <strong>{option.trigger == null ? "—" : price(option.trigger)}</strong>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      {chartShowingHistorical && (
        <div className="v104-history-notice" role="note"
          data-v104-history-notice>
          <div>
            <strong>{ru ? "График отмотан в прошлое" : "Viewing historical candles"}</strong>
            <span>{ru
              ? "Сценарий относится к последней подтверждённой свече. На исторической области его граница намеренно не рисуется."
              : "This scenario belongs to the latest verified candle. Its boundary is intentionally hidden on historical chart windows."}</span>
          </div>
          <button type="button" onClick={onReturnToLatest}>
            <RotateCcw size={14} aria-hidden="true"/>
            {ru ? "К последней свече" : "Latest closed candle"}
          </button>
        </div>
      )}
      {compactAvailable && expanded && (
        <button ref={collapseButtonRef} className="v100-collapse-control" type="button"
          aria-expanded={true} aria-controls={detailId}
          onClick={() => toggleExpanded(false)}>
          <ChevronDown size={15} aria-hidden="true"/>
          {ru ? "Свернуть до компактного вида" : "Collapse to compact view"}
        </button>
      )}
      <div id={detailId} data-v100-body hidden={compactAvailable && !expanded}>
      <div className="v97-focus-overview">
        <div className="v97-focus-title">
          <span className="v97-focus-symbol" aria-hidden="true"><GitBranch size={18}/></span>
          <div>
            <span className="v97-focus-kicker">{professionalPreview ? "VETO / SCENARIO FOCUS" : "VETO / SCENARIO FOCUS · V104"}</span>
            <strong>{ru ? "Выбранное условие" : "Selected condition"}
              <small>{context.symbol} · {context.interval.toUpperCase()}</small>
            </strong>
          </div>
        </div>
        <div className="v97-focus-boundary">
          {verified && scenario.trigger != null
            ? <><span>{displayDirection}</span><strong>{price(scenario.trigger)}</strong></>
            : <strong>{ru ? "ИСТОЧНИК НЕ ПОДТВЕРЖДЁН" : "SOURCE UNVERIFIED"}</strong>}
        </div>
        <button type="button" className="v97-focus-dismiss" onClick={onDismiss}
          aria-label={ru ? "Убрать условие с графика" : "Dismiss chart condition"}
          title={ru ? "Закрыть условие" : "Dismiss condition"}>
          <X size={18}/>
        </button>
      </div>
      {verified && distance.status === "OBSERVED" && (
        <div className="v99-observed-distance"
          role="region"
          aria-label={ru ? "Положение последней закрытой свечи" : "Last closed candle versus scenario boundary"}
          data-v99-market-position={distance.position}
          data-v99-replay={distance.historical ? "historical" : "observed"}>
          <div className="v99-observed-distance-metrics">
            <div>
              <span>{distance.historical
                ? (ru ? "ЗАКРЫТИЕ В REPLAY" : "CLOSE IN REPLAY")
                : (ru ? "ПОСЛЕДНЕЕ ЗАКРЫТИЕ" : "LATEST CLOSED CANDLE")}</span>
              <strong>{price(distance.lastClosedPrice)}</strong>
            </div>
            <div>
              <span>{ru ? "РАССТОЯНИЕ ОТ ГРАНИЦЫ" : "DISTANCE FROM BOUNDARY"}</span>
              <strong>{price(distance.absoluteDifference)}
                <small> · {distance.percentFromBoundary.toFixed(2)}%</small></strong>
            </div>
          </div>
          <p className="v99-observed-distance-context">
            {distance.position === "AT"
              ? (ru ? "Закрытие точно на границе." : "The candle closed exactly at the boundary.")
              : (ru ? "Закрытие " : "Closed ") +
                (distance.position === "ABOVE"
                  ? (ru ? "выше " : "above ")
                  : (ru ? "ниже " : "below ")) +
                (ru ? "выбранной границы." : "the selected boundary.")}
            {" "}
            {distance.beyondSelectedBoundary
              ? (ru
                  ? "Граница пересечена на этом срезе, но это не подтверждает два будущих закрытия."
                  : "The last close is beyond the boundary, but the two future closes are not confirmed.")
              : (ru
                  ? "Условие двух будущих закрытий ещё не подтверждено."
                  : "The two-future-close condition is not yet confirmed.")}
            <small>{new Date(distance.lastCloseTime).toISOString().replace("T", " ").slice(0,19)} UTC · {ru
              ? "Закрытая свеча, не текущая котировка и не сигнал сделки."
              : "Closed candle, not a live quote or trade signal."}</small>
          </p>
        </div>
      )}
      {verified && navigation.options.length > 1 && (
        <nav className="v98-scenario-switcher"
          aria-label={ru ? "Переключение проверенных сценариев" : "Switch verified scenarios"}>
          <span>{ru ? "БЫСТРОЕ ПЕРЕКЛЮЧЕНИЕ" : "QUICK SCENARIO SWITCH"}</span>
          <div role="group" aria-label={ru ? "Направление сценария" : "Scenario direction"}>
            {navigation.options.map(option => {
              const active = option.id === scenario.id;
              return (
                <button type="button" key={option.id}
                  data-v98-direction={option.direction}
                  aria-pressed={active}
                  onClick={() => { if (!active) onSelectScenario(option); }}>
                  {option.direction === "ABOVE"
                    ? <ArrowUp size={15} aria-hidden="true"/>
                    : <ArrowDown size={15} aria-hidden="true"/>}
                  <span>{option.direction === "ABOVE"
                    ? (ru ? "Выше" : "Above")
                    : (ru ? "Ниже" : "Below")}
                    <strong>{option.trigger == null ? "—" : price(option.trigger)}</strong>
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      )}
      {verified && explanation && (
        <>
          <div className="v97-focus-proofline">
            <span><ShieldCheck size={13} aria-hidden="true"/>
              {ru ? "Подтверждённая граница из закрытых свечей" : "Observed boundary from closed candles"}</span>
            <span>{ru ? "УСЛОВНО · НЕ СИГНАЛ" : "CONDITIONAL · NOT A SIGNAL"}</span>
          </div>
          <details className="v97-focus-details">
            <summary>
              <ClipboardCheck size={15} aria-hidden="true"/>
              {ru ? "Правила этого сценария" : "Scenario verification rules"}
              <ChevronDown size={15} aria-hidden="true"/>
            </summary>
            <div className="v97-focus-logic">
              <div><b>01</b><span><strong>{ru ? "Активация" : "Activation"}</strong>
                {explanation.confirmation}</span></div>
              <div><b>02</b><span><strong>{ru ? "Отмена" : "Invalidation"}</strong>
                {explanation.invalidation}</span></div>
              <small>{explanation.horizon} · {explanation.evidence.length}
                {ru ? " исходных объектов" : " verified objects"}</small>
            </div>
          </details>
        </>
      )}
      {!verified && <p className="v97-focus-warning" role="status">
        {ru
          ? "Точный исходный срез или граница больше не подтверждены. Действия с этим условием недоступны."
          : "The original chart slice or boundary is no longer verified. Scenario actions are withheld."}
      </p>}
      <div className="v97-focus-actions" data-v98-highlight={sourceHighlighted ? "active" : "inactive"}>
        <button type="button" onClick={onOpenScenarios}>
          {ru ? "Все сценарии" : "All scenarios"} <ArrowUpRight size={14}/>
        </button>
        <button type="button" className="v98-focus-level"
          disabled={!evidenceObject} aria-pressed={sourceHighlighted}
          onClick={() => { if(evidenceObject) onFocusEvidence(evidenceObject.id); }}>
          {sourceHighlighted
            ? (ru ? "Уровень выделен" : "Level highlighted")
            : (ru ? "Уровень на графике" : "Show chart level")}
          <Crosshair size={15} aria-hidden="true"/>
        </button>
        <button type="button" disabled={!evidenceObject}
          onClick={() => { if(evidenceObject) onOpenEvidence(evidenceObject.id); }}>
          {ru ? "Паспорт уровня" : "Level evidence"} <ShieldCheck size={15}/>
        </button>
      </div>
      </div>
    </section>
  );
}
