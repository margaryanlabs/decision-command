import { ArrowUpRight, CheckCircle2, Clock3, Compass, ShieldAlert, ShieldCheck, XCircle } from "lucide-react";
import type { ChartContext } from "@/domain/chart-intelligence";
import type { ChartScenario } from "@/domain/chart-scenarios";
import { buildDecisionCardModel, type DecisionCardCheck } from "@/domain/veto-charts-v156-decision-card";
import { formatVetoPrice } from "@/domain/veto-price-format";
import "./veto-charts-v156-decision-card.css";

const checkText: Record<DecisionCardCheck["id"], {ru:string;en:string}> = {
  source:{ru:"Закрытые свечи и источник",en:"Closed candles & source"},
  confirmation:{ru:"Подтверждение следующих закрытий",en:"Future close confirmation"},
  volume:{ru:"Проверка объёма",en:"Volume evidence"},
  risk:{ru:"Допуск по бюджету риска",en:"Risk-budget admission"},
};
const unverifiedReason = (reason:string,ru:boolean) =>
  reason==="REPLAY" ? (ru?"Режим истории: текущий вывод намеренно скрыт.":"Replay mode: current verdict withheld.") :
  reason==="HISTORICAL_PAN" ? (ru?"Просматривается прошлый участок. Вернитесь к последней свече.":"Historical viewport: return to latest closed candle.") :
  (ru?"Нет полного подтверждённого текущего среза.":"A complete verified current snapshot is unavailable.");

export function VetoChartsV156DecisionCard({context,ru,onScenario}:{
  context:ChartContext;ru:boolean;onScenario:(scenario:ChartScenario)=>void;
}) {
  const card=buildDecisionCardModel(context);
  const regime=card.regime==="UP"?(ru?"Восходящий":"Uptrend")
    :card.regime==="DOWN"?(ru?"Нисходящий":"Downtrend")
    :card.regime==="RANGE"?(ru?"Диапазон":"Range"):"—";
  const stamp=card.observedAt===null?"—":new Date(card.observedAt).toLocaleString(
    ru?"ru-RU":"en-GB",{timeZone:"UTC",day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"})+" UTC";
  const condition=(s:ChartScenario|null)=>s?.trigger!=null&&Number.isFinite(s.trigger)
    ?(s.direction==="ABOVE"?(ru?"Выше ":"Above "):(ru?"Ниже ":"Below "))+formatVetoPrice(s.trigger)
    :"—";
  return <section className="v156-decision" data-v156-decision-card data-verdict={card.verdict}
    aria-label={ru?"VETO: карточка торгового решения":"VETO decision card"}>
    <div className="v156-accent-line" aria-hidden="true"/>
    <div className="v156-head">
      <div className="v156-identity"><span className="v156-symbol"><Compass size={16}/></span>
        <div><small>VETO / DECISION INTELLIGENCE</small><strong>{ru?"Проверка торговой идеи":"Trade thesis review"}</strong></div>
      </div>
      <span className="v156-verdict"><ShieldAlert size={14}/>
        {card.verified?"WAIT · NO TRADE":ru?"НЕТ ДАННЫХ":"DATA UNAVAILABLE"}</span>
    </div>
    <div className="v156-meta">
      <span><b>{context.symbol}</b> / {context.interval.toUpperCase()}</span>
      <span>{ru?"Режим":"Regime"}: <b>{regime}</b></span>
      <span>{ru?"Последняя закрытая":"Last closed"}: <b>{stamp}</b></span>
    </div>
    <div className="v156-message">
      <span className="v156-message-icon"><ShieldCheck size={21}/></span>
      <div>
        <h3>{card.verified?(ru?"Есть наблюдения. Нет допуска к сделке.":"Observations exist. Trade not approved.")
          :(ru?"Текущее решение скрыто":"Current assessment withheld")}</h3>
        <p>{card.verified
          ?(ru?"Уровни остаются условными. Два последующих закрытия ещё не подтвердили сценарий; лимит риска и разрешение на исполнение здесь не проверены."
            :"Levels are conditional. Two subsequent closes have not confirmed a scenario; risk admission and execution authority are not established here.")
          :unverifiedReason(card.reason,ru)}</p>
      </div>
    </div>
    <div className="v156-grid">
      <div className="v156-case"><small>01 / {ru?"ОСНОВНОЙ СЦЕНАРИЙ":"PRIMARY CONDITION"}</small>
        <strong>{condition(card.primary)}</strong>
        <span>{card.primary?(ru?"Гипотеза для наблюдения":"Observed hypothesis"):
          ru?"Нет проверенного сценария":"No verified scenario"}</span>
      </div>
      <div className="v156-case"><small>02 / {ru?"АЛЬТЕРНАТИВА":"ALTERNATIVE"}</small>
        <strong>{condition(card.alternative)}</strong>
        <span>{card.alternative?(ru?"Альтернативный уровень":"Alternate condition"):
          ru?"Нет проверенной альтернативы":"No verified alternative"}</span>
      </div>
    </div>
    <div className="v156-checks">
      <div className="v156-checks-title"><span>{ru?"ПОЧЕМУ VETO ОЖИДАЕТ":"WHY VETO WAITS"}</span>
        <small>{ru?"Проверка условий, не сигнал":"Evidence checks, not a signal"}</small></div>
      <div className="v156-checks-grid">
        {card.checks.map(check=><div key={check.id} className="v156-check" data-state={check.status}>
          {check.status==="pass"?<CheckCircle2 size={15}/>:
            check.status==="caution"?<XCircle size={15}/>:<Clock3 size={15}/>}
          <span>{ru?checkText[check.id].ru:checkText[check.id].en}</span>
          <b>{check.status==="pass"?(ru?"ПРОВЕРЕНО":"VERIFIED"):
            check.status==="caution"?(ru?"ВНИМАНИЕ":"CAUTION"):
            ru?"НЕ ПОДТВЕРЖДЕНО":"NOT VERIFIED"}</b>
        </div>)}
      </div>
    </div>
    <div className="v156-bottom">
      <div><strong><ShieldAlert size={14}/>{ru?"Без торгового допуска":"No execution authority"}</strong>
        <small>{ru?"Не ордер, не рекомендация и не прогноз прибыли.":"Not an order, advice, or profit forecast."}</small></div>
      <button type="button" disabled={!card.primary} onClick={()=>{if(card.primary)onScenario(card.primary);}}>
        {ru?"Показать условие на графике":"Inspect condition on chart"}<ArrowUpRight size={15}/>
      </button>
    </div>
  </section>;
}
