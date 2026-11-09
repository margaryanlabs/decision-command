import { ArrowDown, ArrowUp, ArrowUpRight, ChevronDown, ClipboardCheck, Crosshair, GitBranch, ShieldCheck, X } from "lucide-react";
import type { ChartContext } from "@/domain/chart-intelligence";
import type { ChartScenario } from "@/domain/chart-scenarios";
import { buildScenarioResearch } from "@/domain/chart-scenario-research";
import { explainV96Scenario } from "@/domain/veto-charts-v96-scenario-explanation";
import { buildV98ScenarioNavigation } from "@/domain/veto-charts-v98-scenario-navigation";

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
};
const price = (n: number) =>
  new Intl.NumberFormat("en-US", { maximumFractionDigits: 6 }).format(n);

/** Read-only bridge between the exact selected scenario revision and chart.
 * Does not start a Watch, place an order, or synthesize a new condition. */
export function VetoChartsV97ScenarioFocus({
  scenario, context, ru, onDismiss, onOpenScenarios, onOpenEvidence,
  onFocusEvidence, onSelectScenario, selectedEvidenceId,
}: Props) {
  const item = buildScenarioResearch(context).find(
    record => record.scenario?.id === scenario.id &&
      record.scenario.contextKey === scenario.contextKey,
  );
  const explanation = item ? explainV96Scenario(item, context, ru) : null;
  const verified = explanation?.status === "SOURCE_BACKED";
  const navigation = buildV98ScenarioNavigation(context, scenario);
  const displayDirection = scenario.direction === "ABOVE"
    ? (ru ? "ВЫШЕ" : "ABOVE")
    : (ru ? "НИЖЕ" : "BELOW");
  const evidenceObject = verified
    ? explanation.evidence.find(object => object.id === scenario.evidenceObjectId) : undefined;
  const sourceHighlighted = !!evidenceObject && selectedEvidenceId === evidenceObject.id;
  return (
    <section
      className="v97-scenario-focus"
      aria-label={ru ? "Выбранное условие на графике" : "Selected chart condition"}
      data-v97-scenario-focus
      data-v97-proof={verified ? "SOURCE_BACKED" : "UNAVAILABLE"}
      data-v97-context={context.replaying ? "REPLAY" : "OBSERVED"}
    >
      <div className="v97-focus-overview">
        <div className="v97-focus-title">
          <span className="v97-focus-symbol" aria-hidden="true"><GitBranch size={18}/></span>
          <div>
            <span className="v97-focus-kicker">VETO / SCENARIO FOCUS · V98</span>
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
    </section>
  );
}
