import {useState} from "react";
import {appendFoundryRevision,HELIX_DRAFT_LIMIT,type FoundryRevision} from "@/domain/veto-helix-foundry";
import {HELIX_PROTOCOL} from "@/domain/veto-helix-research";
import "./veto-helix-foundry.css";
import {VetoHelixBacktestArchive} from "./veto-helix-backtest-archive";

export function VetoHelixFoundry({ru,showArchive=true}:{ru:boolean;showArchive?:boolean}){
 const [history,setHistory]=useState<readonly FoundryRevision[]>([]);
 const [symbol,setSymbol]=useState("BTC"),[hypothesis,setHypothesis]=useState(""),[datasetRef,setDatasetRef]=useState("");
 const [trainStart,setTrainStart]=useState(""),[trainEnd,setTrainEnd]=useState(""),[testEnd,setTestEnd]=useState("");
 const [fee,setFee]=useState(""),[slippage,setSlippage]=useState(""),[funding,setFunding]=useState("");
 const [selected,setSelected]=useState<number|null>(null),[failed,setFailed]=useState(false);
 const draft=history.find(v=>v.revision===selected)??history.at(-1)??null;
 const numeric=(s:string)=>s.trim()!==""?Number(s):NaN;
 function save(){
  try{
   const id=history[0]?.id??crypto.randomUUID();
   const next=appendFoundryRevision(history,{symbol,hypothesis,datasetRef,trainStart,trainEnd,testEnd,feeBps:numeric(fee),slippageBps:numeric(slippage),fundingBps:numeric(funding)},id,Date.now());
   if(!next){setFailed(true);return;}
   setHistory(next);setSelected(next.length);setFailed(false);
  }catch{setFailed(true);}
 }
 return <><section className="vh-foundry vi-panel" data-helix-strategy-foundry aria-label="HELIX Strategy Foundry">
  <header><span className="vhx-eyebrow">HELIX / STRATEGY FOUNDRY</span><h2>{ru?"Исследовательский конструктор":"Research foundry"}</h2>
   <p>{ru?"Версионный план проверки существующего HELIX_RESEARCH_V1. Только память открытой страницы: не серверная стратегия, не запуск Paper или Live. Скопируйте паспорт перед выходом.":"Versioned study plan for the existing HELIX_RESEARCH_V1. In-memory on this page only: no server strategy, Paper start or Live execution. Copy the passport before leaving."}</p></header>
  <form className="vh-foundry-grid" onSubmit={e=>{e.preventDefault();save();}}>
   <label>{ru?"Инструмент · Binance USD-M":"Instrument · Binance USD-M"}<select value={symbol} onChange={e=>setSymbol(e.target.value)}>{["BTC","ETH","SOL"].map(s=><option key={s} value={s}>{s}USDT perpetual</option>)}</select></label>
   <label>{ru?"Ссылка-идентификатор набора (не проверена)":"Dataset/version label (unverified)"}<input required maxLength={160} value={datasetRef} onChange={e=>setDatasetRef(e.target.value)}/></label>
   <label className="vh-foundry-wide">{ru?"Проверяемая гипотеза":"Testable hypothesis"}<textarea required maxLength={1200} rows={3} value={hypothesis} onChange={e=>setHypothesis(e.target.value)}/></label>
   <label>{ru?"Начало обучения UTC":"Training start UTC"}<input type="date" required value={trainStart} onChange={e=>setTrainStart(e.target.value)}/></label>
   <label>{ru?"Граница train/test UTC":"Train/test boundary UTC"}<input type="date" required value={trainEnd} onChange={e=>setTrainEnd(e.target.value)}/></label>
   <label>{ru?"Конец теста UTC (исключён)":"Test end UTC (exclusive)"}<input type="date" required value={testEnd} onChange={e=>setTestEnd(e.target.value)}/></label>
   <label>{ru?"Комиссия за сторону, bps":"Fee per side, bps"}<input type="number" required min={0} max={100} step="any" value={fee} onChange={e=>setFee(e.target.value)}/></label>
   <label>{ru?"Проскальзывание за сторону, bps":"Slippage per side, bps"}<input type="number" required min={0} max={100} step="any" value={slippage} onChange={e=>setSlippage(e.target.value)}/></label>
   <label>{ru?"Абсолютный стресс-прокси funding, bps":"Absolute funding stress proxy, bps"}<input type="number" required min={0} max={HELIX_PROTOCOL.maxFundingAbsoluteBps} step="any" value={funding} onChange={e=>setFunding(e.target.value)}/></label>
   <p className="vh-foundry-wide">{ru?"Минимум 201 календарный день для train, 30 для test; периоды не пересекаются, дата окончания не в будущем. Это план, не подтверждение наличия свечей.":"At least 201 calendar days for train, 30 for test; nonoverlapping intervals, end not in future. A plan, not verified candle availability."}</p>
   <button className="vi-action" type="submit" disabled={history.length>=HELIX_DRAFT_LIMIT}>{history.length?(ru?"Зафиксировать новую версию":"Freeze next revision"):(ru?"Создать исследовательский черновик":"Create research draft")}</button>
   {failed&&<p role="alert">{ru?"Версия не создана. Проверьте даты, поля, границы затрат и лимит версий.":"Revision not created. Check dates, fields, cost bounds and revision limit."}</p>}
  </form>
  <details><summary>{ru?"Неизменяемые параметры исходного протокола":"Frozen baseline protocol parameters"}</summary>
   <dl className="vh-foundry-grid">{Object.entries(HELIX_PROTOCOL).map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
  </details>
  {draft&&<section className="vh-foundry-passport" data-helix-research-passport>
   <h3>Research Passport</h3>
   <label>{ru?"Версия черновика":"Draft revision"}<select value={draft.revision} onChange={e=>setSelected(Number(e.target.value))}>{history.map(v=><option key={v.revision} value={v.revision}>v{v.revision} · {v.symbol}</option>)}</select></label>
   <p>{draft.id} · v{draft.revision} · {new Date(draft.createdAt).toISOString()}</p>
   <dl className="vh-foundry-grid"><div><dt>{ru?"Набор данных":"Dataset"}</dt><dd>{ru?"Не проверен":"Unverified"}</dd></div><div><dt>Backtest</dt><dd>{ru?"Не запущен":"Not run"}</dd></div><div><dt>Validation</dt><dd>{ru?"Не запущена":"Not run"}</dd></div><div><dt>Paper / Live</dt><dd>{ru?"Допуск не предоставлен":"Not authorized"}</dd></div></dl>
   <label>{ru?"Паспорт для копирования (JSON)":"Copyable passport (JSON)"}<textarea readOnly rows={12} value={JSON.stringify(draft,null,2)} onFocus={e=>e.currentTarget.select()}/></label>
  </section>}
 </section>{showArchive&&<VetoHelixBacktestArchive ru={ru}/>}</>;
}
