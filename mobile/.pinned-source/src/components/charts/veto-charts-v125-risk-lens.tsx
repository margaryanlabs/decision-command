/** Optional hypothetical risk illustration; NEVER a real account balance or order.
 * Reuses the existing pure veto-trade-risk-preview engine.
 */
import {useState} from "react";
import {Calculator,ChevronDown,ShieldCheck} from "lucide-react";
import type {ChartScenario} from "@/domain/chart-scenarios";
import {tradeRiskPreview} from "@/domain/veto-trade-risk-preview";
import {formatVetoPrice} from "@/domain/veto-price-format";

const money=(v:number)=>new Intl.NumberFormat("en-US",{
 style:"currency",currency:"USD",maximumFractionDigits:2}).format(v);
export function VetoChartsV125RiskLens({ru,above,below}:{
 ru:boolean;above:ChartScenario|null;below:ChartScenario|null;
}){
 const [side,setSide]=useState<""|"ABOVE"|"BELOW">("");
 const [notional,setNotional]=useState("");
 const [equity,setEquity]=useState("");
 const [costs,setCosts]=useState("");
 const scenario=side==="ABOVE"?above:side==="BELOW"?below:null;
 const entry=scenario?.trigger,stop=scenario?.invalidation;
 const hasValues=notional.trim()!==""&&
   Number.isFinite(Number(notional))&&Number(notional)>0;
 const hasBounds=entry!=null&&stop!=null&&
   Number.isFinite(entry)&&Number.isFinite(stop)&&entry>0&&stop>0;
 const validEquity=equity.trim()===""||(Number.isFinite(Number(equity))&&Number(equity)>0);
 const validCosts=costs.trim()===""||(Number.isFinite(Number(costs))&&Number(costs)>=0);
 const preview=hasValues&&hasBounds&&validEquity&&validCosts?
   tradeRiskPreview({
     side:side==="ABOVE"?"LONG":"SHORT",entry:entry!,stop:stop!,
     positionUsd:Number(notional),
     ...(equity.trim()?{accountEquityUsd:Number(equity)}:{}),
     ...(costs.trim()?{estimatedRoundTripCostPct:Number(costs)}:{}),
   }):null;
 return <details className="v125-risk-lens" data-v125-risk-lens>
   <summary><span><Calculator size={14}/>{ru?"RISK LENS · КАЛЬКУЛЯТОР":"RISK LENS · CALCULATOR"}</span>
    <span>{ru?"Пример убытка без ордеров":"Hypothetical loss, no orders"} <ChevronDown size={14}/></span>
   </summary>
   <div className="v125-risk-content">
    <p>{ru?"Расчёт только для иллюстративной линейной позиции. Границы сценария — не готовые вход и стоп. Суммы вводите сами.":
      "Illustrative linear position only. Scenario boundaries are not a trade entry or stop. Enter your own assumptions."}</p>
    <div className="v125-risk-fields">
     <label>{ru?"Условный сценарий":"Scenario"}
       <select value={side} onChange={e=>setSide(e.target.value as ""|"ABOVE"|"BELOW")}>
        <option value="">{ru?"Выберите условие":"Select condition"}</option>
        {above&&<option value="ABOVE">{ru?"Выше":"Above"} {formatVetoPrice(above.trigger)}</option>}
        {below&&<option value="BELOW">{ru?"Ниже":"Below"} {formatVetoPrice(below.trigger)}</option>}
       </select>
     </label>
     <label>{ru?"Размер позиции · USD":"Notional · USD"}
      <input type="number" min="0.01" inputMode="decimal" value={notional}
       placeholder="1000" onChange={e=>setNotional(e.target.value)}/>
     </label>
     <label>{ru?"Капитал для расчёта · USD":"Hypothetical equity · USD"}
      <input type="number" min="0.01" inputMode="decimal" value={equity}
       placeholder={ru?"Необязательно":"Optional"} onChange={e=>setEquity(e.target.value)}/>
     </label>
     <label>{ru?"Издержки туда-обратно · %":"Assumed round-trip costs · %"}
      <input type="number" min="0" max="20" step="0.01" inputMode="decimal"
       value={costs} placeholder={ru?"Необязательно":"Optional"}
       onChange={e=>setCosts(e.target.value)}/>
     </label>
    </div>
    {preview?<div className="v125-risk-output" role="status">
     <div><small>{ru?"ОЦЕНОЧНЫЙ УБЫТОК ДО ИЗДЕРЖЕК":"ESTIMATED LOSS BEFORE COSTS"}</small>
       <strong>{money(preview.estimatedStopLossUsd)}</strong></div>
     <div><small>{ru?"РАССТОЯНИЕ ДО ОТМЕНЫ":"INVALIDATION DISTANCE"}</small>
       <strong>{preview.stopDistancePct.toFixed(2)}%</strong></div>
     <div><small>{ru?"РИСК ОТ КАПИТАЛА":"SHARE OF HYPOTHETICAL EQUITY"}</small>
       <strong>{preview.accountRiskPct!==null?preview.accountRiskPct.toFixed(2)+"%":"—"}</strong></div>
     <div><small>{ru?"ПОТЕРЯ С ЗАДАННЫМИ ИЗДЕРЖКАМИ":"LOSS WITH ASSUMED COSTS"}</small>
       <strong>{preview.estimatedTotalLossUsd!==null?money(preview.estimatedTotalLossUsd):"—"}</strong></div>
    </div>:<p className="v125-risk-unavailable" role="status">
      {ru?"Выберите допустимый сценарий и введите размер позиции. Если уровень отмены отсутствует или расположен некорректно, расчёт не показывается.":
        "Select a valid scenario and enter the position size. Without a valid invalidation boundary the preview is withheld."}</p>}
    <div className="v125-risk-disclaimer"><ShieldCheck size={14}/>
     {ru?"Только гипотетическая арифметика: не учитываются гэпы, реальное проскальзывание, funding и ликвидация. Никакие ордера не отправляются.":
      "Hypothetical math only: real gaps, slippage, funding and liquidation rules are excluded. No orders are sent."}
    </div>
   </div>
  </details>;
}
