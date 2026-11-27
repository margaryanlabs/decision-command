/**
 * V196 Decision Proof Readout
 * Presentation of existing V125 conditional evidence only.
 * Never converts a chart scenario into a signal or automated trade authority.
 */
import type {V125DecisionSurface} from "./veto-charts-v125-decision-surface.ts";

export type V196DecisionCheckStatus = "observed"|"conditional"|"pending"|"withheld"|"not_assessed";
export type V196DecisionCheck = {
  id:"closed_slice"|"boundary"|"confirmation"|"risk_authority";
  status:V196DecisionCheckStatus;
  label:string;
  detail:string;
};
export type V196DecisionReadout = {
  headline:string;
  explanation:string;
  checks:V196DecisionCheck[];
  admitsTrade:false;
  evidenceScope:"CLOSED_BAR_CONDITIONAL";
};

/** Shared decision checklist accepts only the evidence facts it evaluates.
 * A research hypothesis does not need an executable ChartScenario identity. */
export type DecisionCheckInput=Pick<V125DecisionSurface,"state"|"reason">&{
 above:Pick<NonNullable<V125DecisionSurface["above"]>,"state"|"trigger"|"confirmation">|null;
 below:Pick<NonNullable<V125DecisionSurface["below"]>,"state"|"trigger"|"confirmation">|null;
};
export function buildV196DecisionReadout(data:DecisionCheckInput,ru:boolean):V196DecisionReadout {
  const ready=data.state==="READY"&&data.reason==="CURRENT_CLOSED_CANDLES";
  const validBoundary=(scenario:DecisionCheckInput["above"]):boolean=>
    ready && !!scenario && scenario.state==="CONDITIONAL" &&
    scenario.trigger!==null && Number.isFinite(scenario.trigger) &&
    scenario.trigger>0 && scenario.confirmation==="TWO_FUTURE_CONSECUTIVE_CLOSES";
  const hasBoundary=validBoundary(data.above)||validBoundary(data.below);
  const blockedDetail=data.reason==="REPLAY"
    ? (ru?"Исторический replay; нельзя трактовать как текущий рынок.":"Historical replay; not a current market decision.")
    : data.reason==="HISTORICAL_PAN"
      ? (ru?"График перемещён в историю; вернитесь к последней закрытой свече.":"Historical viewport; return to the latest closed candle.")
      : (ru?"Нет пригодного текущего среза закрытых свечей.":"No usable current closed-bar slice.");
  const explanation=!ready ? blockedDetail :
    !hasBoundary
      ? (ru?"Нет проверенной условной границы для этого среза.":"No eligible conditional boundary in this slice.")
      : (ru?"Граница условная: для подтверждения нужны два последующих закрытия; допуск к сделке не установлен.":
        "Boundary is conditional: two subsequent closes are required; trade admission is not established.");
  const checks:V196DecisionCheck[]=[
    {
      id:"closed_slice",status:ready?"observed":"withheld",
      label:ru?"Контекст закрытых свечей":"Closed-bar context",
      detail:ready
        ? (ru?"Структурные проверки текущего среза пройдены. Это не проверка live-котировки.":
          "Current slice passed structural checks; this does not verify a live quote.")
        : blockedDetail,
    },
    {
      id:"boundary",status:hasBoundary?"conditional":"withheld",
      label:ru?"Условный сценарий":"Conditional scenario",
      detail:hasBoundary
        ? (ru?"Граница из подтверждённых исторических объектов; не готовый сигнал.":
          "Boundary from confirmed historical objects; not an entry signal.")
        : (ru?"Нет пригодной условной границы для рассмотрения.":
          "No eligible conditional boundary to consider."),
    },
    {
      id:"confirmation",status:hasBoundary?"pending":"withheld",
      label:ru?"Подтверждение":"Confirmation",
      detail:hasBoundary
        ? (ru?"Нужны два будущих последовательных закрытия за границей; здесь они не аттестуются.":
          "Two future consecutive closes beyond the level are required; not certified here.")
        : (ru?"Нет условного уровня — подтверждать нечего.":
          "No conditional level available for confirmation."),
    },
    {
      id:"risk_authority",status:"not_assessed",
      label:ru?"Допуск и риск":"Risk & authority",
      detail:ru
        ? "Этот HUD не проверяет серверный Risk Firewall, комиссии и исполнение; торговля не разрешена."
        : "This HUD does not certify server risk firewall, fees or execution; trading is not authorized.",
    },
  ];
  return {
    headline:"WAIT · NO TRADE",
    explanation,
    checks,
    admitsTrade:false,
    evidenceScope:"CLOSED_BAR_CONDITIONAL",
  };
}
