import { ArrowUpRight, CheckCircle2, ChevronDown, Clock3, Compass, ShieldAlert, XCircle } from "lucide-react";
import type { ChartContext } from "@/domain/chart-intelligence";
import type { ChartScenario } from "@/domain/chart-scenarios";
import { buildDecisionCardModel, type DecisionCardCheck } from "@/domain/veto-charts-v156-decision-card";
import { formatVetoPrice } from "@/domain/veto-price-format";
import "./veto-charts-v156-decision-card.css";

const checks: Record<DecisionCardCheck["id"],{ru:string;en:string}> = {
  source:{ru:"Закрытые свечи и источник",en:"Closed candles and source"},
  confirmation:{ru:"Подтверждение последующих закрытий",en:"Future close confirmation"},
  volume:{ru:"Достаточность объёмных данных",en:"Volume evidence"},
  risk:{ru:"Допуск по бюджету риска",en:"Risk-budget authorization"},
};
const sourceReason=(reason:string,ru:boolean)=>
  reason==="REPLAY"?(ru?"Режим истории: текущее решение скрыто.":"Replay: current decision withheld."):
  reason==="HISTORICAL_PAN"?(ru?"Исторический участок: вернитесь к последней закрытой свече.":"Historical viewport: return to the latest closed candle."):
  (ru?"Недостаточно проверенных текущих данных.":"Verified current market data are not available.");

export function VetoChartsV156DecisionCard({context,ru,onScenario}:{
  context:ChartContext;ru:boolean;onScenario:(scenario:ChartScenario)=>void;
}){
  const card=buildDecisionCardModel(context);
  const regime=card.regime==="UP"?(ru?"Рост":"Uptrend"):
    card.regime==="DOWN"?(ru?"Снижение":"Downtrend"):
    card.regime==="RANGE"?(ru?"Диапазон":"Range"):"—";
  const stamp=card.observedAt===null?"—":new Date(card.observedAt).toLocaleString(
    ru?"ru-RU":"en-GB",{timeZone:"UTC",day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"})+" UTC";
  const condition=(s:ChartScenario|null)=>s?.trigger!==null&&s?.trigger!==undefined&&Number.isFinite(s.trigger)
    ?(s.direction==="ABOVE"?(ru?"Выше ":"Above "):(ru?"Ниже ":"Below "))+formatVetoPrice(s.trigger)
    :"—";
  const confirmed=card.checks.filter(check=>check.status==="pass").length;
  return <section className="v156-decision" data-v156-decision-card data-verdict={card.verdict}
    aria-label={ru?"VETO: карточка торгового решения":"VETO decision review"}>
    <header className="v156-head">
      <div className="v156-identity"><span className="v156-symbol"><Compass size={17}/></span>
        <div><small>VETO / DECISION CARD</small><strong>{ru?"Проверка идеи":"Decision review"}</strong></div>
      </div>
      <span className="v156-verdict"><ShieldAlert size={13}/>
        {card.verified?"WAIT":ru?"NO DATA":"NO DATA"}</span>
    </header>
    <div className="v156-summary">
      <div className="v156-facts">
        <span>{context.symbol} <i/> {context.interval.toUpperCase()}</span>
        <span>{ru?"Режим":"Regime"}: <b>{regime}</b></span>
        <span className="v156-timestamp">{stamp}</span>
      </div>
      <div className="v156-claim">
        <strong>{card.verified?(ru?"Условия для сделки не подтверждены":"Trade conditions are not confirmed"):
          (ru?"Текущий анализ недоступен":"Current review unavailable")}</strong>
        <p>{card.verified?(ru?"VETO видит условный уровень, но не выдаёт торговый допуск.":"VETO identifies a conditional level, not permission to trade."):
          sourceReason(card.reason,ru)}</p>
      </div>
    </div>
    <div className="v156-brief">
      <div className="v156-brief-item">
        <small>{ru?"БЛИЖАЙШЕЕ УСЛОВИЕ":"NEAREST CONDITION"}</small>
        <strong>{condition(card.primary)}</strong>
      </div>
      <div className="v156-brief-item">
        <small>{ru?"АЛЬТЕРНАТИВА":"ALTERNATIVE"}</small>
        <strong>{condition(card.alternative)}</strong>
      </div>
    </div>
    <details className="v156-details">
      <summary>
        <span className="v156-detail-left"><CheckCircle2 size={15}/><b>{ru?"Почему WAIT?":"Why WAIT?"}</b></span>
        <span className="v156-detail-right">{card.verified?(ru?"Проверено ":"Verified ")+confirmed+"/"+card.checks.length:
          (ru?"Нет подтверждения":"Unverified")}<ChevronDown size={16}/></span>
      </summary>
      <div className="v156-expanded">
        <p>{ru?"Это исследовательская проверка, не торговый приказ. Условные сценарии требуют двух будущих закрытий. Risk Budget не даёт автоматического разрешения боту.":"This is research, not an order. Conditional scenarios require two future closes; Risk Budget does not grant bot execution authority."}</p>
        <div className="v156-check-list">
          {card.checks.map(check=><div key={check.id} className="v156-check" data-state={check.status}>
            {check.status==="pass"?<CheckCircle2 size={15}/>:
              check.status==="caution"?<XCircle size={15}/>:<Clock3 size={15}/>}
            <span>{ru?checks[check.id].ru:checks[check.id].en}</span>
            <b>{check.status==="pass"?(ru?"ПРОВЕРЕНО":"VERIFIED"):
              check.status==="caution"?(ru?"ВНИМАНИЕ":"CAUTION"):
              ru?"НЕ ПОДТВЕРЖДЕНО":"UNVERIFIED"}</b>
          </div>)}
        </div>
        <div className="v156-disclaimer"><ShieldAlert size={14}/>
          <span>{ru?"Не ордер, не рекомендация и не прогноз прибыли.":"Not an order, advice, or profit forecast."}</span>
        </div>
      </div>
    </details>
    <footer className="v156-footer">
      <span>{ru?"Последняя закрытая свеча":"Last closed candle"} · {stamp}</span>
      <button type="button" disabled={!card.primary} onClick={()=>{if(card.primary)onScenario(card.primary);}}>
        {ru?"На график":"View on chart"}<ArrowUpRight size={15}/>
      </button>
    </footer>
  </section>;
}
