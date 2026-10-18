import { Activity, Clock3, FlaskConical, ShieldCheck, AlertCircle } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { usePublicEvidence } from "@/data/intelligence/use-public-evidence";
import "./live-shadow-watch-v2.css";

type ShadowSummary={
 protocol:string;preregistered:number;future_observed:number;future_missing:number;
 pending:number;observed_utc_weeks:number;
 mean_raw_directional_bps:number|null;median_raw_directional_bps:number|null;
 independently_validated:boolean;trading_authorized:boolean;
};
type ShadowCase={
 audit_id:string;symbol:string;direction:"long"|"short";
 enrolled_at:string;frozen_score:number;frozen_net_edge_bps:number;
 target_at:string;
};
type ShadowOutcome={
 audit_id:string;status:"FUTURE_PRICE_OBSERVED"|"MISSING_FUTURE_PRICE";
 raw_directional_move_bps:number|null;
};
function fixed(value:number|null|undefined,n=2){
 return typeof value==="number"&&Number.isFinite(value)?
 (value>0?"+":"")+value.toFixed(n):"—";
}
/** Cohort research is an independent observational experiment, never a trading recommendation. */
export function LiveShadowWatchV2(){
 const {locale}=useI18n();const ru=locale==="ru";
 const summary=usePublicEvidence<ShadowSummary>("/veto_entry_shadow_v2_summary?select=*",30_000);
 const cases=usePublicEvidence<ShadowCase>(
   "/veto_entry_shadow_v2_cases?select=audit_id,symbol,direction,enrolled_at,frozen_score,frozen_net_edge_bps,target_at&order=enrolled_at.desc&limit=12",30_000);
 const outcomes=usePublicEvidence<ShadowOutcome>(
   "/veto_entry_shadow_v2_outcomes?select=audit_id,status,raw_directional_move_bps&order=assessed_at.desc&limit=120",30_000);
 const loading=[summary,cases,outcomes].some(x=>x.transport==="CONNECTING");
 const unavailable=[summary,cases,outcomes].some(x=>x.transport==="DEGRADED"||x.transport==="MISSING_ENV");
 const aggregate=summary.rows[0];
 const byAudit=new Map(outcomes.rows.map(row=>[row.audit_id,row]));
 return <section className="veto-shadow-v2" aria-label="Frozen positive-edge shadow research">
   <div className="veto-shadow-v2__header">
     <div>
       <span className="veto-shadow-v2__eyebrow"><FlaskConical size={15}/> VETO / SHADOW WATCH V2</span>
       <h4>{ru?"Проверяем то, что ENTRY отбрасывает":"Researching opportunities that ENTRY rejects"}</h4>
       <p>{ru
         ?"Это второй, отдельно зарегистрированный исследовательский протокол. Берём только свежие WAIT с положительным наблюдаемым net edge, score от 40 до 64, покрытием ≥80%, без жёсткого VETO. Исходный торговый фильтр 64 остаётся неизменным."
         :"A separate pre-registered research protocol. Only fresh WAIT with observed positive net edge, score 40–63.99, ≥80% coverage and no hard veto can be frozen. The production 64-point admission policy is unchanged."}</p>
     </div>
     <span className="veto-shadow-v2__badge"><ShieldCheck size={14}/> RESEARCH ONLY</span>
   </div>
   {loading?<p className="veto-shadow-v2__notice"><Clock3 size={15}/>{ru?"Получаем серверные записи…":"Loading server research receipts…"}</p>:
     unavailable?<p className="veto-shadow-v2__notice"><AlertCircle size={15}/>{ru?"Проверка источника недоступна; результатов не заявляем.":"Source unavailable; no experimental outcomes claimed."}</p>:
     <>
       <div className="veto-shadow-v2__metrics">
         <div><small>{ru?"ЗАФИКСИРОВАНО ЗАРАНЕЕ":"FROZEN BEFORE FOLLOW-UP"}</small><strong>{aggregate?.preregistered??0}</strong></div>
         <div><small>{ru?"БУДУЩАЯ ЦЕНА НАЙДЕНА":"FUTURE PRICE OBSERVED"}</small><strong>{aggregate?.future_observed??0}</strong></div>
         <div><small>{ru?"ОЖИДАЮТ / НЕТ ЦЕНЫ":"PENDING / MISSING QUOTE"}</small><strong>{aggregate?.pending??0} / {aggregate?.future_missing??0}</strong></div>
         <div><small>{ru?"МЕДИАНА НАПРАВЛЕННОГО ДВИЖЕНИЯ":"MEDIAN RAW DIRECTIONAL MOVE"}</small><strong>{fixed(aggregate?.median_raw_directional_bps)} <i>bps</i></strong></div>
       </div>
       {cases.rows.length? <div className="veto-shadow-v2__cases">
         <span className="veto-shadow-v2__eyebrow">{ru?"ПОСЛЕДНИЕ ЗАФИКСИРОВАННЫЕ ГИПОТЕЗЫ":"LATEST FROZEN CASES"}</span>
         {cases.rows.map(row=>{
           const observed=byAudit.get(row.audit_id);
           return <div className="veto-shadow-v2__case" key={row.audit_id}>
             <div><strong>{row.symbol} · {row.direction.toUpperCase()}</strong>
                <small>Score {fixed(row.frozen_score,1)} / 64 · net edge {fixed(row.frozen_net_edge_bps,3)} bps</small>
             </div>
             <span data-status={observed?.status??"PENDING"}>{observed?.status==="FUTURE_PRICE_OBSERVED"
               ? (ru?"Движение +15 минут":"15m directional move")+": "+fixed(observed.raw_directional_move_bps)+" bps"
               : observed?.status==="MISSING_FUTURE_PRICE"
                ? ru?"Будущая цена отсутствует":"Future price missing"
                :ru?"Проверка ещё впереди":"Future receipt pending"}</span>
           </div>;
         })}
       </div>:<div className="veto-shadow-v2__empty">
         <Activity size={16}/>
         <p>{ru
           ?"Пока нет зафиксированных V2-кандидатов. Это не ошибка: сервер не создаёт гипотезу без свежего реального edge и цены до контрольного горизонта."
           :"No pre-registered V2 candidates yet. The server will not manufacture cases without source-fresh positive edge and a real pre-horizon price receipt."}</p>
       </div>}
       <p className="veto-shadow-v2__footnote">{ru
         ?"Горизонт: 15 минут; проверка только по следующему реальному наблюдению Hyperliquid в двухминутном окне. Никаких задним числом отобранных выигрышей. Отражается движение цены в направлении гипотезы, БЕЗ исполнения, проскальзывания и P&L. Вероятность успеха и торговая пригодность не доказаны."
         :"Horizon: 15 minutes; outcomes use the first actual Hyperliquid price in the next two-minute verification window. No retrospective winners, execution fills, slippage or P&L. Directional price movement is observational and does not establish predictive or trading value."}</p>
     </>
   }
 </section>;
}
