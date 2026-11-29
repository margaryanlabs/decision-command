/** V138: optional chart-side risk math. No orders, signals, accounts or writes. */
import {useState} from "react";
import {Calculator,ChevronDown,ShieldAlert} from "lucide-react";
import type {ChartScenario} from "@/domain/chart-scenarios";
import {tradeRiskBudgetPreview,chartPositionNotionalCap,tradeRiskPreview,reviewChartPositionDraft} from "@/domain/veto-trade-risk-preview";
import {formatVetoPrice} from "@/domain/veto-price-format";

type Side=""|"ABOVE"|"BELOW";
type RiskBoundary=Pick<ChartScenario,"trigger"|"invalidation">;
const money=(v:number)=>new Intl.NumberFormat("en-US",{
 style:"currency",currency:"USD",maximumFractionDigits:2,
}).format(v);
const validAmount=(v:string)=>v.trim()!==""&&Number.isFinite(Number(v));
const riskReasonText:Record<string,readonly [string,string]>={
 SOURCE_UNAVAILABLE:["Источник данных недоступен.","Verified data unavailable."],
 INVALID_DRAFT:["Укажите корректные параметры позиции.","Enter valid position assumptions."],
 COSTS_UNSPECIFIED:["Укажите оценку комиссий и других издержек.","Enter estimated fees and other costs."],
 RISK_LIMIT_EXCEEDED:["Расчётный риск превышает указанный лимит.","Estimated risk exceeds your stated limit."],
 NET_TARGET_NONPOSITIVE:["После издержек расчётная цель не даёт положительного результата.","Estimated target is not positive after costs."],
 BUYING_POWER_UNKNOWN:["Не определён условный предел покупательной способности.","Illustrative buying power is unknown."],
 BUYING_POWER_EXCEEDED:["Размер позиции превышает условный предел покупательной способности.","Position exceeds illustrative buying power."],
};
export function VetoChartsV138RiskBudget({ru,sourceReady,above,below,marketKind,defaultExpanded=false}:{
 defaultExpanded?:boolean;
 ru:boolean;sourceReady:boolean;above:RiskBoundary|null;below:RiskBoundary|null;marketKind?:"spot"|"perp";
}){
 const [side,setSide]=useState<Side>("");
 const [capital,setCapital]=useState("");
 const [riskPct,setRiskPct]=useState("1");
 const [costPct,setCostPct]=useState("");
 const [leverage,setLeverage]=useState("");
 const cap=marketKind&&validAmount(capital)?chartPositionNotionalCap(Number(capital),marketKind==="perp",validAmount(leverage)?Number(leverage):undefined):null;
 const scenario=sourceReady?(side==="ABOVE"?above:side==="BELOW"?below:null):null;
 const entry=scenario?.trigger,stop=scenario?.invalidation;
 const hasBounds=entry!=null&&stop!=null&&Number.isFinite(entry)&&Number.isFinite(stop)&&entry>0&&stop>0;
 const inputsReady=hasBounds&&validAmount(capital)&&validAmount(riskPct)&&
   (costPct.trim()===""||validAmount(costPct))&&(!marketKind||cap!==null)&&!(marketKind==="spot"&&side==="BELOW");
 const estimate=inputsReady?tradeRiskBudgetPreview({
   side:side==="ABOVE"?"LONG":"SHORT",
   entry:entry!,stop:stop!,
   accountEquityUsd:Number(capital),riskBudgetPct:Number(riskPct),
   ...(costPct.trim()?{estimatedRoundTripCostPct:Number(costPct)}:{}),
   ...(cap!==null?{maxNotionalUsd:cap}:{}),
 }):null;
 const review=marketKind?reviewChartPositionDraft({ready:sourceReady, buyingPowerCap:cap,preview:estimate&&estimate.hypotheticalNotionalCeilingUsd>=0.01?tradeRiskPreview({side:side==="ABOVE"?"LONG":"SHORT",entry,stop,positionUsd:estimate.hypotheticalNotionalCeilingUsd,accountEquityUsd:Number(capital),maxAccountRiskPct:Number(riskPct),...(marketKind==="perp"?{leverage:Number(leverage)}:{}),...(costPct.trim()?{estimatedRoundTripCostPct:Number(costPct)}:{})}):null}):null;
 return <details open={defaultExpanded?true:undefined} className="v138-risk-budget" data-v138-risk-budget>
   <summary><Calculator size={14}/><span>{ru?"Бюджет риска":"Risk budget"}</span>
     <small>{ru?"Только расчёт":"Math only"}</small><ChevronDown size={13}/></summary>
   <div className="v138-risk-panel">
     <p>{ru?"Оценка допустимого размера условной позиции по вашему капиталу и риску. Граница сценария — не готовый стоп-ордер.":
       "Illustrative position ceiling using your capital and risk limit. Scenario invalidation is not a ready-to-use stop order."}</p>
     <div className="v138-risk-fields">
       <label>{ru?"Условие":"Condition"}
         <select data-v138-risk-side value={side} onChange={e=>setSide(e.target.value as Side)}>
           <option value="">{ru?"Выберите уровень":"Select boundary"}</option>
           {sourceReady&&above&&<option value="ABOVE">{ru?"Выше":"Above"} {formatVetoPrice(above.trigger)}</option>}
           {sourceReady&&below&&marketKind!=="spot"&&<option value="BELOW">{ru?"Ниже":"Below"} {formatVetoPrice(below.trigger)}</option>}
         </select></label>
       <label>{ru?"Капитал · USD":"Equity · USD"}
         <input data-v138-risk-capital type="number" min="0.01" max="1000000000" step="any"
           inputMode="decimal" autoComplete="off" value={capital} placeholder="10000"
           onChange={e=>setCapital(e.target.value)}/></label>
       {marketKind==="perp"&&<label>{ru?"Предполагаемое плечо":"Assumed leverage"}
         <input data-v138-risk-leverage type="number" min="1" max="125" step="any" value={leverage} placeholder="1" onChange={e=>setLeverage(e.target.value)}/></label>}
       <label>{ru?"Риск на сценарий · %":"Risk limit · %"}
         <input data-v138-risk-limit type="number" min="0.01" max="100" step="0.1"
           inputMode="decimal" autoComplete="off" value={riskPct}
           onChange={e=>setRiskPct(e.target.value)}/></label>
       <label>{ru?"Издержки туда-обратно · %":"Round-trip costs · %"}
         <input data-v138-risk-costs type="number" min="0" max="20" step="0.01"
           inputMode="decimal" autoComplete="off" value={costPct} placeholder={ru?"Не указаны":"Not entered"}
           onChange={e=>setCostPct(e.target.value)}/></label>
     </div>
     {!sourceReady?<div className="v138-risk-hold" role="status"><ShieldAlert size={14}/>
       {ru?"Данные закрытых свечей недоступны — расчёт заблокирован.":
         "Verified closed-bar data unavailable; calculation withheld."}</div>:
       !estimate?<div className="v138-risk-hold" role="status"><ShieldAlert size={14}/>
         {hasBounds?(ru?"Укажите корректные параметры капитала, риска и издержек.":
           "Enter valid equity, risk limit and cost assumptions."):
           (ru?"Выберите условие с корректной границей отмены на противоположной стороне.":
             "Select a conditional boundary with valid opposite-side invalidation.")}</div>:
       <div className="v138-risk-result" data-v138-risk-result>
         <div><small>{ru?"Бюджет условного убытка":"Illustrative loss budget"}</small>
           <strong>{money(estimate.requestedRiskBudgetUsd)}</strong></div>
         <div><small>{ru?"Расчётный потолок позиции":"Hypothetical notional ceiling"}</small>
           <strong>{money(estimate.hypotheticalNotionalCeilingUsd)}</strong></div>
         <div><small>{ru?"До границы отмены":"Distance to invalidation"}</small>
           <strong>{estimate.stopDistancePct.toFixed(2)}%</strong></div>
         <div><small>{ru?"Издержки учтены":"Costs included"}</small>
           <strong>{estimate.costsIncluded?(ru?"По вашей оценке":"User estimate"):(ru?"НЕТ":"NO")}</strong></div>
       </div>}
     {review&&<div data-chart-risk-review={review.state} data-firewall-admission={review.firewallAdmission} data-trade-authorized="false" role="status">
       <small>{ru?"Локальная проверка модели":"Local model review"} · {review.state==="WAIT"?(ru?"Требуется проверка":"Review required"):(ru?"Только модельный расчёт":"Model review only")}</small>
       {review.reasons.length>0&&<ul data-vcd-risk-explanations>{review.reasons.map(reason=><li key={reason}>{riskReasonText[reason]?.[ru?0:1]??(ru?"Требуется дополнительная проверка.":"Additional review required.")}</li>)}</ul>}
       {review.reasons.length>0&&<details className="vcd-risk-diagnostics"><summary>{ru?"Диагностика":"Diagnostics"}</summary><code>{review.reasons.join(" · ")}</code></details>}
       {cap!==null&&<small>{ru?"Условный предел покупательной способности":"Illustrative buying power"}: {money(cap)}</small>}
       <p>{ru?"Серверный Risk Firewall не запрошен. Торговый допуск не установлен.":"Server Risk Firewall not requested. No trade admission."}</p>
     </div>}
     {marketKind&&<small>{ru?"Котировки USD/USDC/USDT для иллюстрации считаются эквивалентными USD; реальный курс и доступная маржа не проверяются.":"USD/USDC/USDT quotes are treated as USD for illustration; actual conversion and available margin are not verified."}</small>}
     <p className="v138-risk-disclaimer">{ru?
       "Гипотетический линейный инструмент. Не учитывает гэпы, funding, ликвидацию и реальное проскальзывание. Не является рекомендацией, торговым допуском или настройкой Paper Bot. Данные и сумма не отправляются на сервер.":
       "Hypothetical linear instrument only. Excludes gaps, funding, liquidation and actual slippage. Not trading advice, trade admission or a Paper Bot setting. Inputs are not sent to a server."}</p>
   </div>
 </details>;
}
