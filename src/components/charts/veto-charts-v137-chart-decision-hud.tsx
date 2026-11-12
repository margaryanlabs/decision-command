/** V137: compact, source-bound on-chart status. Never a trading command. */
import {ChevronDown,Compass,ArrowUpRight,ShieldAlert} from "lucide-react";
import type {ChartContext} from "@/domain/chart-intelligence";
import type {ChartScenario} from "@/domain/chart-scenarios";
import {buildV125DecisionSurface} from "@/domain/veto-charts-v125-decision-surface";
import {formatVetoPrice} from "@/domain/veto-price-format";
import {VetoChartsV138RiskBudget} from "./veto-charts-v138-risk-budget";
import {buildChartPaperReviewReceipt,type ChartPaperReviewReceipt} from "@/domain/veto-charts-v139-paper-review";

export function VetoChartsV137DecisionHud({context,ru,onScenario,onReviewPaper,paperEnabled}:{
 context:ChartContext;ru:boolean;onScenario:(scenario:ChartScenario)=>void;
 onReviewPaper:(receipt:ChartPaperReviewReceipt)=>void;paperEnabled:boolean;
}){
 const data=buildV125DecisionSurface(context);
 const valid=data.state==="READY";
 const candidates=valid?[data.above,data.below].filter((s):s is ChartScenario=>
   !!s&&s.state==="CONDITIONAL"&&s.trigger!==null&&Number.isFinite(s.trigger)):[];
 const primary=data.currentPrice!==null?
   [...candidates].sort((a,b)=>Math.abs(a.trigger!-data.currentPrice!)-
     Math.abs(b.trigger!-data.currentPrice!))[0]??null:candidates[0]??null;
 const secondary=candidates.find(s=>s!==primary)??null;
 const paperReview=buildChartPaperReviewReceipt(context,primary);
 const regime=valid?(data.regime==="UP"?(ru?"Рост":"Up"):
   data.regime==="DOWN"?(ru?"Снижение":"Down"):
   data.regime==="RANGE"?(ru?"Диапазон":"Range"):"—"):"—";
 const reason=data.reason==="REPLAY"?(ru?"Историческая реконструкция":"Historical replay"):
   data.reason==="HISTORICAL_PAN"?(ru?"Исторический участок":"Historical viewport"):
   !valid?(ru?"Данные не подтверждены":"Source not verified"):
   primary?(ru?"Есть условия, нет допуска к сделке":"Conditions exist; no trade approval"):
   (ru?"Нет проверенных условий":"No verified conditions");
 const renderCase=(s:ChartScenario|null,label:string)=>{
   const trigger=s?.trigger;
   return <div className="v137-hud-case" key={label}>
     <small>{label}</small>
     <strong>{trigger!=null&&valid?
       (s?.direction==="ABOVE"?"↑ ":"↓ ")+formatVetoPrice(trigger):"—"}</strong>
     {s&&valid&&<button type="button" onClick={()=>onScenario(s)}>
       {ru?"На график":"On chart"}<ArrowUpRight size={12}/></button>}
   </div>;
 };
 return <details className="v137-chart-hud" data-v137-chart-hud
   data-v137-source={data.state} aria-label={ru?"Решение VETO на графике":"VETO on-chart decision"}>
   <summary><Compass size={14}/><b>VETO</b><strong>WAIT</strong>
     <span>{regime}</span><ChevronDown size={13}/></summary>
   <div className="v137-chart-hud-panel">
     <div className="v137-hud-title"><ShieldAlert size={14}/>
       <strong>{ru?"ПОЧЕМУ БЕЗ СДЕЛКИ":"WHY NO TRADE"}</strong></div>
     <p>{reason}</p>
     <div className="v137-hud-cases">
       {renderCase(primary,ru?"Ближайшее условие":"Nearest condition")}
       {renderCase(secondary,ru?"Альтернатива":"Alternative")}
     </div>
     <small>{ru?"Условные уровни из проверенных свечей. Требуются два следующих закрытия. Это не вход, стоп или рекомендация.":
       "Conditional levels from verified closed bars. Two future closes required. Not an entry, stop or recommendation."}</small>
     <div className="v138-hud-provenance" data-v138-hud-provenance>
       <small>{ru?"Рыночный срез":"Market snapshot"}</small>
       <strong>{valid&&data.lastClose!==null?
         new Date(data.lastClose).toLocaleString(ru?"ru-RU":"en-GB",{
           timeZone:"UTC",day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit",
         })+" UTC":"—"}</strong>
       <span>{ru?"Только проверенные закрытые свечи · не прямой приказ боту":
         "Verified closed candles only · not an instruction to a bot"}</span>
     </div>
     {paperEnabled&&paperReview&&<div className="v139-review-entry" data-v139-chart-paper-entry>
       <span>{ru?"Сценарий · независимый серверный журнал":"Scenario · independent server ledger"}</span>
       <button type="button" onClick={()=>onReviewPaper(paperReview)}>
         {ru?"Сверить с Paper-журналом":"Compare with Paper ledger"}<ArrowUpRight size={13}/>
       </button>
       <small>{ru?"Решение графика не запускало бота. Серверные записи пока не связаны общим Decision ID.":
         "This chart scenario did not start a bot. Server records have no shared Decision ID yet."}</small>
     </div>}
     <VetoChartsV138RiskBudget key={context.symbol+":"+context.interval}
       ru={ru} sourceReady={valid} above={data.above} below={data.below}/>
     <div className="v137-hud-veto">WAIT · NO TRADE
       <span>{ru?"Допуск к торговле не установлен":"Trade admission not established"}</span></div>
   </div>
 </details>;
}
