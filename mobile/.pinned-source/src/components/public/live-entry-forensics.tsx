import { useMemo } from "react";
import { AlertTriangle, Activity, ArrowUpRight, Clock3, FlaskConical, Radar, ShieldAlert, ShieldCheck } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { usePublicEvidence } from "@/data/intelligence/use-public-evidence";
import { LiveShadowWatchV2 } from "./live-shadow-watch-v2";
import "./live-entry-forensics.css";

type Admission = {
 symbol:string;direction:"long"|"short";event_ts:string;expires_at:string;
 action:"ENTER_LONG"|"ENTER_SHORT"|"WAIT"|"VETO";
 score:number;net_edge_bps:number|null;required_edge_bps:number;
 evidence_coverage:number;hard_vetoes:string[];review_reasons:string[];
 model_version:string;
};
type MarketState = {symbol:string;event_ts:string;market_state:string;data_quality_status:string};
type GateReceipt = {
 id:string;captured_at:string;symbol:string;direction:string;gate_reason:string;
 shadow_watch:boolean;source_current:boolean;champion_action:string;
};
type ShadowOutcome = {case_id:string;status:string;directional_move_bps:number|null};
const SYMBOLS=["BTC","ETH","SOL","BNB","XRP","DOGE","AVAX","LINK","SUI","AAVE"] as const;
const THRESHOLD_SCORE=64; // Current published AdmissionPolicy.min_admission_score. Never used to grant ENTRY.
const MAX_AGE_MS=65_000;
type Problem = "STALE_SOURCE"|"HARD_RISK_VETO"|"FORECAST_UNOBSERVED"|"INCOMPLETE_EVIDENCE"|
 "ECONOMIC_HURDLE"|"SCORE_BELOW_ADMISSION"|"MARKET_NOT_READY"|"SAFETY_REVIEW"|"PUBLISHED_WAIT"|"PUBLISHED_ENTRY";
const labels:Record<Problem,[string,string]>={
 STALE_SOURCE:["Stale decision or market-state receipt","Решение или состояние рынка устарело"],
 HARD_RISK_VETO:["Hard risk veto","Жёсткая блокировка риска"],
 FORECAST_UNOBSERVED:["Forecast edge unavailable","Прогнозируемое преимущество не рассчитано"],
 INCOMPLETE_EVIDENCE:["Independent coverage below 80%","Независимое покрытие ниже 80%"],
 ECONOMIC_HURDLE:["Forecast does not clear economic gate","Прогноз не проходит издержки и риск-порог"],
 SCORE_BELOW_ADMISSION:["Score below policy reference 64","Оценка ниже порога политики 64"],
 MARKET_NOT_READY:["Market state not READY","Состояние рынка не READY"],
 SAFETY_REVIEW:["Data quality / market safety review","Качество данных / риск требуют проверки"],
 PUBLISHED_WAIT:["Published WAIT; no admission evidence","Опубликован WAIT; допуска нет"],
 PUBLISHED_ENTRY:["Published admission — verify full risk desk","Допуск опубликован — проверьте риск-контур"],
};
export function findEntryBlockers(
 row:Admission|undefined,market:MarketState|undefined,now:number
):Problem[]{
 if(!row || !market || !Number.isFinite(now) ||
    !Number.isFinite(Date.parse(row.event_ts)) ||
    !Number.isFinite(Date.parse(market.event_ts)) ||
    now-Date.parse(row.event_ts)>MAX_AGE_MS ||
    now-Date.parse(market.event_ts)>MAX_AGE_MS ||
    Date.parse(row.event_ts)>now+5_000 ||
    Date.parse(market.event_ts)>now+5_000 ||
    !(Date.parse(row.expires_at)>now))return ["STALE_SOURCE"];
 const out:Problem[]=[];
 if(row.hard_vetoes?.length)out.push("HARD_RISK_VETO");
 if(row.net_edge_bps===null || !Number.isFinite(row.net_edge_bps))out.push("FORECAST_UNOBSERVED");
 if(row.evidence_coverage<80)out.push("INCOMPLETE_EVIDENCE");
 if(row.review_reasons?.includes("EDGE_DOES_NOT_CLEAR_COST_AND_RISK_HURDLE"))out.push("ECONOMIC_HURDLE");
 if(row.score<THRESHOLD_SCORE)out.push("SCORE_BELOW_ADMISSION");
 if(market.market_state!=="READY")out.push("MARKET_NOT_READY");
 if(market.data_quality_status!=="GOOD" || row.review_reasons?.includes("DEGRADED_MARKET_DATA"))out.push("SAFETY_REVIEW");
 if(!out.length)out.push(row.action.startsWith("ENTER")?"PUBLISHED_ENTRY":"PUBLISHED_WAIT");
 return out;
}
const number=(value:number|null,digits=1)=>value===null||!Number.isFinite(value)?"—":value.toFixed(digits);
const age=(ts:string|undefined,now:number)=>{
 if(!ts)return "—";const t=Date.parse(ts);if(!Number.isFinite(t))return "—";
 const seconds=Math.max(0,Math.floor((now-t)/1000));
 return seconds<120?seconds+"s":Math.floor(seconds/60)+"m";
};
export function LiveEntryForensics({now}:{now:number}){
 const {locale}=useI18n();const ru=locale==="ru";
 const admissions=usePublicEvidence<Admission>("/veto_trade_admission_latest?select=symbol,direction,event_ts,expires_at,action,score,net_edge_bps,required_edge_bps,evidence_coverage,hard_vetoes,review_reasons,model_version&order=event_ts.desc",12_000);
 const market=usePublicEvidence<MarketState>("/veto_market_state_latest?select=symbol,event_ts,market_state,data_quality_status&order=symbol.asc",12_000);
 const audit=usePublicEvidence<GateReceipt>("/veto_entry_gate_audit?select=id,captured_at,symbol,direction,gate_reason,shadow_watch,source_current,champion_action&order=captured_at.desc&limit=120",30_000);
 const shadow=usePublicEvidence<ShadowOutcome>("/veto_entry_shadow_outcomes?select=case_id,status,directional_move_bps&order=settled_at.desc&limit=120",30_000);
 const isPending=[admissions,market,audit,shadow].some(x=>x.transport==="CONNECTING");
 const error=[admissions,market,audit,shadow].some(x=>x.transport==="DEGRADED"||x.transport==="MISSING_ENV");
 const byKey=useMemo(()=>new Map(admissions.rows.map(r=>[r.symbol.toUpperCase()+":"+r.direction,r])),[admissions.rows]);
 const bySymbol=useMemo(()=>new Map(market.rows.map(m=>[m.symbol.toUpperCase(),m])),[market.rows]);
 const evaluated=SYMBOLS.flatMap(symbol=>(["long","short"] as const).map(direction=>{
  const row=byKey.get(symbol+":"+direction);
  const m=bySymbol.get(symbol);
  return {symbol,direction,row,market:m,blockers:findEntryBlockers(row,m,now)};
 }));
 const primaryProblems=new Map<Problem,number>();
 for(const item of evaluated){
  const p=item.blockers[0]!;
  primaryProblems.set(p,(primaryProblems.get(p)??0)+1);
 }
 const stalledSymbols=[...new Set(evaluated.filter(x=>x.blockers[0]==="STALE_SOURCE").map(x=>x.symbol))];
 const recentCases=[...new Map(audit.rows.map(x=>[x.id,x])).values()];
 const shadowWatch=recentCases.filter(x=>x.shadow_watch).length;
 const reviewed=shadow.rows.filter(x=>x.status==="OBSERVED").length;
 const missing=shadow.rows.filter(x=>x.status==="MISSING_FUTURE_QUOTE").length;
 return <section className="veto-entry-forensics" aria-label="VETO entry diagnostics">
   <div className="veto-entry-forensics__head">
     <div><span className="veto-entry-forensics__eyebrow"><Radar size={15}/> VETO / ENTRY GATE FORENSICS</span>
       <h3>{ru?"Почему сейчас нет ENTRY?":"Why no verified ENTRY right now?"}</h3>
       <p>{ru
         ?"Сверяем действующие серверные Trade Admission и Market State по каждому направлению. Не повышаем WAIT до ENTRY ради красивой статистики."
         :"Inspect current server Trade Admission and Market State for both sides of every asset. WAIT is never upgraded to ENTRY by presentation code."}</p>
     </div><span className="veto-entry-forensics__status"><ShieldAlert size={15}/>
       {ru?"ТОЛЬКО ПРОВЕРЕННЫЙ ДОПУСК":"PUBLISHED ADMISSION ONLY"}</span>
   </div>
   {isPending?<p className="veto-entry-forensics__notice"><Clock3 size={16}/>{ru?"Загружаем текущие причины…":"Checking current source receipts…"}</p>:
     error?<p className="veto-entry-forensics__notice"><AlertTriangle size={16}/>{ru?"Источники диагностики недоступны. Выводы не подтверждены.":"Source diagnostics unavailable. No live claims."}</p>:<>
     <div className="veto-entry-forensics__summary">
       <div><small>{ru?"НАПРАВЛЕНИЙ":"DIRECTIONS"}</small><strong>{evaluated.length}</strong></div>
       <div><small>{ru?"НЕТ СВЕЖИХ РЕШЕНИЙ":"STALE / MISSING"}</small><strong>{primaryProblems.get("STALE_SOURCE")??0}</strong></div>
       <div><small>{ru?"ПРОГНОЗ НЕИЗВЕСТЕН":"EDGE UNKNOWN"}</small><strong>{primaryProblems.get("FORECAST_UNOBSERVED")??0}</strong></div>
       <div><small>{ru?"НЕ ПРОЙДЕН ЭКОНОМИЧЕСКИЙ ФИЛЬТР":"ECONOMIC GATE"}</small><strong>{primaryProblems.get("ECONOMIC_HURDLE")??0}</strong></div>
     </div>
     {stalledSymbols.length>0?<div className="veto-entry-forensics__stale"><AlertTriangle size={17}/>
       <span>{ru?"Нет свежих публикаций по активам: ":"Source publication stale for: "}
         <strong>{stalledSymbols.join(", ")}</strong>. {ru?"Это проблема охвата источника/скоринга; нельзя представлять их старые WAIT как новые.":
           "Do not present cached WAIT as a new decision. Per-symbol ingestion and scoring need investigation."}</span>
     </div>:null}
     <div className="veto-entry-forensics__table">
       <div className="veto-entry-forensics__tablehead">
         <strong>{ru?"АКТИВ / СТОРОНА":"ASSET / SIDE"}</strong>
         <strong>{ru?"ТЕКУЩИЕ ОГРАНИЧЕНИЯ":"WHAT IS BLOCKING ENTRY"}</strong>
         <strong>{ru?"ПОКАЗАТЕЛИ СЕРВЕРА":"SOURCE METRICS"}</strong>
       </div>
       {evaluated.map(item=><div className="veto-entry-forensics__row" key={item.symbol+item.direction}
         data-state={item.blockers[0]==="STALE_SOURCE"?"stale":item.blockers.includes("PUBLISHED_ENTRY")?"entry":"wait"}>
         <div><strong>{item.symbol} <span>{item.direction.toUpperCase()}</span></strong>
           <small>{item.row?.action??"NO SOURCE"} · {age(item.row?.event_ts,now)} {ru?"назад":"ago"}</small></div>
         <div className="veto-entry-forensics__blocks">
           {item.blockers.slice(0,4).map(kind=><span key={kind} data-kind={kind}>
             {labels[kind][ru?1:0]}</span>)}
         </div>
         <div className="veto-entry-forensics__metrics">
           <span>Score <b>{number(item.row?.score??null)} / 64*</b></span>
           <span>Evidence <b>{number(item.row?.evidence_coverage??null)}%</b></span>
           <span>Net edge <b>{number(item.row?.net_edge_bps??null,2)} bps</b></span>
           <span>Gross hurdle <b>{number(item.row?.required_edge_bps??null,2)} bps</b></span>
         </div>
       </div>)}
     </div>
     <div className="veto-entry-forensics__shadow">
       <div><span className="veto-entry-forensics__eyebrow"><FlaskConical size={15}/> VETO / FROZEN SHADOW WATCH V1</span>
         <h4>{ru?"Параллельная экспериментальная проверка":"Prospective shadow-watch experiment"}</h4>
         <p>{ru
           ?"Сервер раз в 5 минут фиксирует состояние ограничений и отдельно отслеживает только исследовательские watch-кандидаты. Критерии зафиксированы до будущего движения: score ≥50, net edge выше нуля, покрытие ≥80%, нет жёсткого VETO. Это НЕ ENTRY и НЕ прибыльная стратегия."
           :"Every 5 minutes the server freezes observed blockers and may enrol research-only watch cases with score ≥50, positive net edge, ≥80% coverage and no hard veto. These are NOT trade entries, alpha or permission to execute."}</p>
       </div>
       <div className="veto-entry-forensics__shadowcounts">
         <div><small>{ru?"ЗАПИСИ АУДИТА (ПОСЛЕДНИЕ 120)":"AUDIT ROWS (LATEST 120)"}</small><strong>{recentCases.length}</strong></div>
         <div><small>{ru?"WATCH-КАНДИДАТЫ":"WATCH CASES"}</small><strong>{shadowWatch}</strong></div>
         <div><small>{ru?"ПРОВЕРЕНЫ / БЕЗ ЦЕНЫ":"FUTURE QUOTE / MISSING"}</small><strong>{reviewed} / {missing}</strong></div>
       </div>
       <p className="veto-entry-forensics__shadownote"><ShieldCheck size={15}/>
         {ru?"Будущее движение исследуем отдельно по Hyperliquid через 15 минут. Оно не является фактическим P&L, не использует исполнение ордеров и не даёт торговых полномочий.":
           "Forward prices are independently observed on Hyperliquid at +15 minutes; this is a cross-venue research proxy, not actual fills, trading performance or authority."}</p>
     </div>
   </>}
   <LiveShadowWatchV2 />
   <footer className="veto-entry-forensics__footer"><Activity size={16}/>
     <span>{ru
       ?"* 64 — минимальный score из опубликованной политики AdmissionPolicy; расчёт не создаёт сигнал. Net edge уже учитывает оценку издержек, а gross hurdle — порог до вычета издержек. Их нельзя напрямую вычитать друг из друга. Отсутствующие и старые данные не превращаются в WAIT с действующим допуском."
       :"* 64 is the published AdmissionPolicy default minimum score, not an entry signal. Net edge is after estimated costs; gross hurdle is before costs, so the two are NOT directly comparable. Missing or stale receipts never become an active WAIT or ENTRY."}</span>
   </footer>
 </section>;
}
