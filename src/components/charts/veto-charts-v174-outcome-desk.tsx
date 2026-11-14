/**
 * V174 — private, in-browser research follow-up. User imports their OWN
 * previously exported V170 JSON and requests fresh public venue candles.
 * The JSON stays in memory and is never uploaded, stored, or sent to a bot.
 * Observed post-decision price movement is NOT trade PnL or source attestation.
 */
import {useEffect,useRef,useState} from "react";
import {ChevronDown,FileCheck2,RefreshCw,ShieldAlert} from "lucide-react";
import {fetchCandles} from "@/data/market/market-intelligence";
import {researchV169Identity} from "@/domain/veto-charts-v169-research-source";
import type {VetoMarket} from "@/domain/veto-market-catalog";
import {
  verifyV170ResearchReceipt,type V170ResearchReceipt,
} from "@/domain/veto-charts-v170-research-evidence";
import {
  evaluateV174PostDecisionPath,type V174PostDecisionStudy,
} from "@/domain/veto-charts-v174-post-decision-path";
import "./veto-charts-v174-outcome-desk.css";

type ReviewState={
 status:"EMPTY"|"CHECKING_RECEIPT"|"RECEIPT_READY"|
   "FETCHING_MARKS"|"PARTIAL"|"COMPLETE"|"ERROR";
 receipt:V170ResearchReceipt|null;
 report:V174PostDecisionStudy|null;
 error:"INVALID_FILE"|"WRONG_MARKET"|"INVALID_RECEIPT"|
   "SOURCE_UNAVAILABLE"|"OUT_OF_RETENTION"|"NOT_YET"|null;
};
const EMPTY:ReviewState={
  status:"EMPTY",receipt:null,report:null,error:null,
};
const FOUR_HOURS=14_400_000;
const MAX_JSON_BYTES=250_000;
const MAX_FETCH_BARS=200;
const MAX_STUDY_BARS=24;
const messages:Record<NonNullable<ReviewState["error"]>,{ru:string;en:string}>={
 INVALID_FILE:{ru:"Выберите JSON-паспорт V170 размером до 250 КБ.",
   en:"Choose a V170 JSON receipt smaller than 250 KB."},
 WRONG_MARKET:{ru:"Паспорт относится к другому рынку или типу контракта.",
   en:"This receipt belongs to another venue or instrument type."},
 INVALID_RECEIPT:{ru:"Целостность паспорта не подтверждена. Измерения скрыты.",
   en:"Receipt integrity validation failed. Observations withheld."},
 SOURCE_UNAVAILABLE:{ru:"Не удалось подтвердить закрытые свечи источника.",
   en:"Closed source candles could not be checked."},
 OUT_OF_RETENTION:{ru:"Нужный исторический участок отсутствует в доступной выборке.",
   en:"Required past candle interval is outside the available history."},
 NOT_YET:{ru:"Следующая 4H-свеча ещё не закрыта. Результатов пока нет.",
   en:"The next 4h candle has not closed. No observed outcome yet."},
};
const price=(v:number,ru:boolean)=>new Intl.NumberFormat(ru?"ru-RU":"en-US",{
 maximumFractionDigits:5,
}).format(v);
const pct=(v:number)=>(v>0?"+":"")+v.toFixed(3)+"%";
const observedAt=(t:number)=>new Date(t).toISOString().slice(0,16).replace("T"," ")+" UTC";

export function VetoChartsV174OutcomeDesk({symbol,market,ru}:{
  symbol:string;market:VetoMarket|null;ru:boolean;
}){
 const [state,setState]=useState<ReviewState>(EMPTY);
 const sequence=useRef(0);
 const controller=useRef<AbortController|null>(null);
 const canonical=researchV169Identity(symbol,market);
 const identity=canonical?.instrumentId??null;
 useEffect(()=>{
   sequence.current++;
   controller.current?.abort();
   setState(EMPTY);
 },[symbol,identity]);
 useEffect(()=>()=>{sequence.current++;controller.current?.abort();},[]);
 const onFile=async(file:File|undefined)=>{
   const id=++sequence.current;
   controller.current?.abort();
   setState({status:"CHECKING_RECEIPT",receipt:null,report:null,error:null});
   try{
     if(!file||!file.name.toLowerCase().endsWith(".json")||
       file.size<1||file.size>MAX_JSON_BYTES)
       throw new Error("INVALID_FILE");
     const content=await file.text();
     if(content.length>MAX_JSON_BYTES)throw new Error("INVALID_FILE");
     const raw:unknown=JSON.parse(content);
     if(!await verifyV170ResearchReceipt(raw))throw new Error("INVALID_RECEIPT");
     const packet=raw as V170ResearchReceipt;
     if(!canonical||packet.input.instrumentId!==canonical.instrumentId||
        packet.input.symbol!==canonical.symbol)
       throw new Error("WRONG_MARKET");
     if(id!==sequence.current)return;
     setState({status:"RECEIPT_READY",receipt:packet,report:null,error:null});
   }catch(e){
     if(id!==sequence.current)return;
     const name=e instanceof Error?e.message:"INVALID_FILE";
     const error=name==="WRONG_MARKET"?"WRONG_MARKET":
       name==="INVALID_RECEIPT"?"INVALID_RECEIPT":"INVALID_FILE";
     setState({status:"ERROR",receipt:null,report:null,error});
   }
 };
 const review=async()=>{
   const packet=state.receipt;
   if(!packet||!canonical||packet.input.instrumentId!==canonical.instrumentId)
    return;
   const id=++sequence.current;
   controller.current?.abort();
   const abort=new AbortController();
   controller.current=abort;
   setState({status:"FETCHING_MARKS",receipt:packet,report:null,error:null});
   const timeout=window.setTimeout(()=>abort.abort(),12_000);
   try{
     const rows=await fetchCandles(symbol,"4h",MAX_FETCH_BARS,abort.signal);
     const fetchedAtMs=Date.now();
     if(id!==sequence.current||abort.signal.aborted)return;
     // Do not sort, interpolate, replace the venue, or select convenient
     // bars. The first required row must be the immediate next 4h interval.
     if(!Array.isArray(rows)||rows.length===0||rows.length>MAX_FETCH_BARS)
       throw new Error("SOURCE_UNAVAILABLE");
     // An out-of-order, duplicated or sparse response is never sorted into
     // a more favorable path; reject the entire source instead.
     for(let i=0;i<rows.length;i++){
       if(!(i in rows)||!rows[i]||
          !Number.isSafeInteger(rows[i]!.openTime)||
          (i>0&&rows[i]!.openTime<=rows[i-1]!.openTime))
         throw new Error("SOURCE_UNAVAILABLE");
     }
     const start=packet.evaluation.fourHourClosedAt;
     if(typeof start!=="number")throw new Error("INVALID_RECEIPT");
     const first=rows.findIndex(row=>row.openTime===start);
     if(first<0)throw new Error("OUT_OF_RETENTION");
     const following=rows.slice(first,first+MAX_STUDY_BARS);
     const closed:typeof following=[];
     for(let i=0;i<following.length;i++){
       const row=following[i]!;
       if(row.openTime!==start+i*FOUR_HOURS ||
         row.closeTime!==row.openTime+FOUR_HOURS-1 ||
         row.openTime>fetchedAtMs)
         throw new Error("SOURCE_UNAVAILABLE");
       if(row.openTime+FOUR_HOURS>fetchedAtMs)break;
       closed.push(row);
     }
     if(closed.length===0)throw new Error("NOT_YET");
     const study=await evaluateV174PostDecisionPath(packet,{
       symbol:canonical.symbol,instrumentId:canonical.instrumentId,
       fetchedAtMs,
       bars:closed.map(x=>({
         openTime:x.openTime,open:x.open,high:x.high,
         low:x.low,close:x.close,volume:x.volume,
       })),
     },Date.now());
     if(id!==sequence.current||abort.signal.aborted)return;
     if(study.status==="WITHHELD")
       throw new Error("SOURCE_UNAVAILABLE");
     setState({
       status:study.status==="COMPLETE"?"COMPLETE":"PARTIAL",
       receipt:packet,report:study,error:null,
     });
   }catch(e){
     if(id!==sequence.current||abort.signal.aborted)return;
     const message=e instanceof Error?e.message:"SOURCE_UNAVAILABLE";
     const error=message==="OUT_OF_RETENTION"?"OUT_OF_RETENTION":
       message==="NOT_YET"?"NOT_YET":"SOURCE_UNAVAILABLE";
     setState({status:"ERROR",receipt:packet,report:null,error});
   }finally{
     window.clearTimeout(timeout);
     if(controller.current===abort)controller.current=null;
   }
 };
 const busy=state.status==="CHECKING_RECEIPT"||state.status==="FETCHING_MARKS";
 const labels=[{count:1,title:ru?"Следующая 4H":"Next 4h close"},
  {count:6,title:ru?"Через 6 закрытий":"After 6 closes"},
  {count:24,title:ru?"Через 24 закрытия":"After 24 closes"}] as const;
 return <details className="v174-outcome-desk" data-v174-outcome-desk>
   <summary><span>VETO <i>/</i> DECISION FOLLOW-UP</span>
     <span>{ru?"Что было после решения":"What happened next"} <ChevronDown size={14}/></span>
   </summary>
   <div className="v174-outcome-body">
     <p>{ru?
       "Импортируйте свой ранее сохранённый JSON-паспорт V170. VETO сверит целостность и по запросу посмотрит только последующие закрытые свечи выбранного рынка.":
       "Import an earlier V170 JSON receipt. VETO checks its integrity, then on request looks only at subsequent closed candles from the selected market."}</p>
     <label className="v174-outcome-import">
       <FileCheck2 size={14} aria-hidden="true"/>
       {ru?"Выбрать паспорт JSON":"Choose receipt JSON"}
       <input type="file" accept=".json,application/json"
         aria-label={ru?"Выбрать сохранённый паспорт решения":
           "Choose a saved research decision receipt"}
         onChange={event=>{
           const file=event.currentTarget.files?.[0];
           event.currentTarget.value="";
           void onFile(file);
         }}/>
     </label>
     {state.receipt&&<div className="v174-outcome-identity">
       <small>{ru?"Локальное решение":"Local decision"}</small>
       <code>{state.receipt.decisionId}</code>
       <small>{state.receipt.evaluation.protocol} · {state.receipt.evaluation.status}</small>
     </div>}
     {state.receipt&&<button type="button" className="v174-outcome-review"
       disabled={busy} onClick={()=>void review()}>
       <RefreshCw size={14} aria-hidden="true"/>
       {state.status==="FETCHING_MARKS"?(ru?"Проверяем историю…":"Reviewing candles…"):
         (ru?"Проверить последующие свечи":"Check subsequent closed bars")}
     </button>}
     {busy&&<p role="status" className="v174-outcome-notice">{ru?
       "Проверка целостности и доступных наблюдений…":
       "Checking receipt integrity and available observations…"}</p>}
     {state.error&&<p role="status" className="v174-outcome-error">
       <ShieldAlert size={15}/>{messages[state.error][ru?"ru":"en"]}
     </p>}
     {state.report&&<div className="v174-outcome-results" role="status">
       <strong>{ru?"НАБЛЮДЕНИЯ ПОСЛЕ РЕШЕНИЯ":
         "POST-DECISION OBSERVATIONS"}</strong>
       <small>{state.report.status==="COMPLETE"?
         (ru?"Все 24 закрытые 4H-свечи рассмотрены.":"All 24 subsequent closed bars observed."):
         (ru?"Наблюдения неполные. Недоступные горизонты не оцениваются.":
           "Partial history. Missing horizons are not scored.")}</small>
       {labels.map(label=>{
         const mark=state.report?.marks.find(x=>x.subsequentClosedBars===label.count);
         return <div className="v174-outcome-mark" key={label.count}>
           <div><span>{label.title}</span>
             <small>{mark?observedAt(mark.closedAtMs):
               (ru?"Нет закрытых данных":"Not yet observed")}</small></div>
           <strong className={mark?(mark.movePct>0?"v174-positive":
             mark.movePct<0?"v174-negative":"v174-neutral"):"v174-neutral"}>
             {mark?pct(mark.movePct):"—"}</strong>
           {mark&&<small>{price(mark.close,ru)}</small>}
         </div>;
       })}
     </div>}
     <p className="v174-outcome-disclaimer">{ru?
       "Только изменение цены относительно последней закрытой свечи. Не PnL, не исполненная сделка, не подтверждённые биржей данные. Файл не загружается на сервер.":
       "Price movement against the last closed reference only. Not PnL, not an executed trade or exchange-attested proof. Your receipt is never uploaded."}</p>
   </div>
 </details>;
}
