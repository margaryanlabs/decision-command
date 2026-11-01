/** Web-only manual paper scenarios. Never reads live quotes, places orders or persists records. */
import { useEffect, useMemo, useRef, useState } from "react";
import { Calculator, CircleAlert, ClipboardList, Download, FileUp, Pencil, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { sizeCommandManualTrade, type CommandManualTrade, type CommandSizingPreview } from "@/domain/command-trade-workbench";
import { serializePaperScenariosCsv, parsePaperScenariosCsv, allocatePaperScenarioId, MAX_PAPER_SCENARIO_ID } from "@/domain/veto-paper-scenario-export";
import "./veto-paper-scenario-lab.css";

type Scenario = { id:number; assumptions:CommandManualTrade; result:CommandSizingPreview };
const say=(ru:boolean,rus:string,en:string)=>ru?rus:en;
const currency=(n:number)=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:2}).format(n);
const parse=(s:string)=>s.trim()?Number(s):NaN;
const MAX_SCENARIOS=8;

function Amount({label,value,onChange,placeholder}:{label:string;value:string;onChange:(s:string)=>void;placeholder?:string}){
 return <label className="vc-paper-lab__field"><span>{label}</span>
   <input type="number" step="any" inputMode="decimal" value={value} placeholder={placeholder??"—"}
      onChange={e=>onChange(e.currentTarget.value)}/>
 </label>;
}

export function VetoPaperScenarioLab({ru}:{ru:boolean}){
 const [symbol,setSymbol]=useState("BTC");
 const [side,setSide]=useState<"LONG"|"SHORT">("LONG");
 const [entry,setEntry]=useState("");
 const [stop,setStop]=useState("");
 const [target,setTarget]=useState("");
 const [equity,setEquity]=useState("");
 const [risk,setRisk]=useState("1");
 const [cost,setCost]=useState("");
 const [leverage,setLeverage]=useState("1");
 const [journal,setJournal]=useState<Scenario[]>([]);
 const journalRef=useRef(journal);
 useEffect(()=>{journalRef.current=journal;},[journal]);
 const importRequest=useRef(0);
 // An async file read must not show an overwrite dialog after the user
 // navigates away from the lab (or write into an unmounted workspace).
 useEffect(()=>()=>{importRequest.current++;},[]);
 const nextId=useRef(1);
 const [exportError,setExportError]=useState(false);
 const [importError,setImportError]=useState(false);
 const [importedCount,setImportedCount]=useState(0);
 const fileInput=useRef<HTMLInputElement|null>(null);
 const assumptions=useMemo<CommandManualTrade>(()=>({
   symbol,side,entry:parse(entry),stop:parse(stop),target:parse(target),
   equityUsd:parse(equity),budgetPct:parse(risk),roundTripCostPct:parse(cost),
   leverageCap:parse(leverage),
 }),[symbol,side,entry,stop,target,equity,risk,cost,leverage]);
 const result=useMemo(()=>sizeCommandManualTrade(assumptions),[assumptions]);
 const restoreCsv=async(file:File)=>{
   const request=++importRequest.current;
   try{
     if(file.size<=0||file.size>32_768)throw Error("invalid CSV size");
     const rows=parsePaperScenariosCsv(await file.text());
     if(request!==importRequest.current)return;
     if(!rows)throw Error("invalid or inconsistent VETO CSV");
     // An imported journal replaces, rather than silently appends to,
     // the in-memory lab. Never destroy existing notes without permission.
     if(journalRef.current.length>0 && !window.confirm(say(ru,
       "Импорт заменит текущие гипотезы. Продолжить?",
       "Import replaces your current hypotheses. Continue?"))){
       setImportError(false);
       return;
     }
     const highestId=Math.max(...rows.map(item=>item.id));
     nextId.current=highestId===MAX_PAPER_SCENARIO_ID?1:highestId+1;
     setJournal(rows);
     setImportError(false);setExportError(false);setImportedCount(rows.length);
   }catch{
     // Fail closed. Do not erase the existing session on an invalid import.
     if(request!==importRequest.current)return;
     setImportError(true);setImportedCount(0);
   }
 };
 const exportCsv=()=>{
   const csv=serializePaperScenariosCsv(journal);
   if(!csv){setExportError(true);return;}
   let url:string|null=null;
   let link:HTMLAnchorElement|null=null;
   try{
     url=URL.createObjectURL(new Blob(["\uFEFF",csv],{type:"text/csv;charset=utf-8"}));
     link=document.createElement("a");
     link.href=url;
     link.download="VETO_PAPER_hypothetical_scenarios.csv";
     document.body.appendChild(link);
     link.click();
     // Safari's download handler is asynchronous: keep the URL briefly.
     const downloadUrl=url;
     window.setTimeout(()=>URL.revokeObjectURL(downloadUrl),1_000);
     url=null;
     setExportError(false);
   }catch{
     // If creating or clicking the download failed, release the object URL.
     if(url){try{URL.revokeObjectURL(url);}catch{/* platform denied cleanup */}}
     setExportError(true);
   }finally{
     link?.remove();
   }
 };
 const loadScenario=(scenario:Scenario)=>{
   const a=scenario.assumptions;
   setSymbol(a.symbol);setSide(a.side);setEntry(String(a.entry));
   setStop(String(a.stop));setTarget(String(a.target));
   setEquity(String(a.equityUsd));setRisk(String(a.budgetPct));
   setCost(String(a.roundTripCostPct));setLeverage(String(a.leverageCap));
   setExportError(false);setImportError(false);setImportedCount(0);
 };
 const save=()=>{
   if(!result||journal.length>=MAX_SCENARIOS)return;
   const id=allocatePaperScenarioId(journal,nextId.current);
   if(id===null)return;
   importRequest.current++; // New local edits supersede in-flight file reads.
   nextId.current=id===MAX_PAPER_SCENARIO_ID?1:id+1;
   setJournal(prev=>prev.length>=MAX_SCENARIOS?prev:
     [{id,assumptions:{...assumptions},result:{...result}},...prev]);
   setExportError(false);setImportedCount(0);setImportError(false);
 };
 return <section className="vc-paper-lab" aria-label={say(ru,"Бумажная лаборатория сценариев","Paper scenario laboratory")}>
   <header className="vc-paper-lab__header"><Calculator size={24}/>
     <div><small>VETO / PAPER SCENARIO LAB</small>
       <h3>{say(ru,"Проверь свой сценарий","Stress-test your own scenario")}</h3>
       <p>{say(ru,"Вводите свои параметры. Используются существующие формулы VETO Risk Desk; данные рынка не подставляются и сделки не исполняются.",
          "Enter your own assumptions. Uses existing VETO Risk Desk math; no market quote is supplied and no order can be executed.")}</p>
     </div>
   </header>
   <div className="vc-paper-lab__boundary"><ShieldCheck size={16}/>
      {say(ru,"Нет аккаунта или биржи · журнал только в памяти · CSV скачивается лишь по вашему нажатию",
      "No account or exchange · session-memory only · CSV downloads only when you tap Export")}</div>
   <div className="vc-paper-lab__choice" role="group" aria-label={say(ru,"Сторона гипотезы","Hypothetical direction")}>
     {(["LONG","SHORT"] as const).map(dir=><button type="button" key={dir}
       aria-pressed={side===dir} onClick={()=>setSide(dir)}>{dir}</button>)}
   </div>
   <div className="vc-paper-lab__fields">
     <label className="vc-paper-lab__field"><span>{say(ru,"Инструмент","Instrument")}</span>
       <select value={symbol} onChange={e=>setSymbol(e.currentTarget.value)}>
         {["BTC","ETH","SOL","XAU"].map(x=><option value={x} key={x}>{x}</option>)}
       </select></label>
     <Amount label={say(ru,"Капитал, USD","Equity, USD")} value={equity} onChange={setEquity} placeholder="1000"/>
     <Amount label={say(ru,"Вход (гипотеза)","Assumed entry")} value={entry} onChange={setEntry}/>
     <Amount label={say(ru,"Стоп (гипотеза)","Assumed stop")} value={stop} onChange={setStop}/>
     <Amount label={say(ru,"Цель (гипотеза)","Assumed target")} value={target} onChange={setTarget}/>
     <Amount label={say(ru,"Лимит риска, %","Risk budget, %")} value={risk} onChange={setRisk}/>
     <Amount label={say(ru,"Издержки round-trip, %","Round-trip costs, %")} value={cost} onChange={setCost}/>
     <label className="vc-paper-lab__field"><span>{say(ru,"Ограничение плеча","Leverage cap")}</span>
       <select value={leverage} onChange={e=>setLeverage(e.currentTarget.value)}>
         {[1,2,3,5,10].map(n=><option value={n} key={n}>{n}×</option>)}
       </select></label>
   </div>
   {!result?<div className="vc-paper-lab__empty" role="status"><CircleAlert size={19}/>
     <span>{say(ru,"Укажите все параметры. Для LONG стоп ниже входа, цель выше; для SHORT — наоборот. Комиссии нужно ввести явно.",
       "Complete every field. LONG needs stop below entry and target above; SHORT reverses that. Enter the costs explicitly.")}</span>
   </div>:<>
     <div className="vc-paper-lab__results" aria-live="polite">
       <div><small>{say(ru,"Условный объём позиции","Hypothetical notional")}</small><strong>{currency(result.notionalUsd)}</strong></div>
       <div><small>{say(ru,"Убыток на стопе + издержки","Modeled stop loss + costs")}</small><strong className="loss">−{currency(result.worstStopLossUsd)}</strong></div>
       <div><small>{say(ru,"Результат на цели − издержки","Modeled target after costs")}</small>
         <strong>{result.netTargetGainUsd<0?"−":"+"}{currency(Math.abs(result.netTargetGainUsd))}</strong></div>
       <div><small>{say(ru,"Reward / risk после издержек","Net reward / risk")}</small><strong>{result.rrAfterAssumedCosts}:1</strong></div>
     </div>
     <div className="vc-paper-lab__risk" data-exceeded={result.budgetExceeded}>
       <CircleAlert size={16}/><span>{result.budgetExceeded?
         say(ru,"Модельный риск превысил установленный лимит. Это не одобрение.",
         "Modeled risk exceeds the user limit. This is not an approval."):
         say(ru,"Расчётный риск в заданном лимите. Это не торговый допуск.",
         "Modeled risk fits your limit. This is not a trading admission.")}
         {" "}{say(ru,"Начальная маржа (условно): ","Indicative margin: ")}{currency(result.indicativeMarginUsd)}
       </span>
     </div>
     {result.riskWarnings.includes("SHORT_LOSSES_CAN_EXCEED_STOP_ESTIMATE")?
       <p className="vc-paper-lab__caution" role="note">{say(ru,
         "Для короткой позиции убыток может превысить модельный стоп: гэп, проскальзывание и маржа здесь не рассчитываются.",
         "For a short position, losses may exceed the modeled stop; gaps, slippage and margin mechanics are not calculated.")}</p>:null}
     <button type="button" className="vc-paper-lab__save" disabled={journal.length>=MAX_SCENARIOS||allocatePaperScenarioId(journal,nextId.current)===null} onClick={save}>
       <Plus size={17}/>{say(ru,"Сохранить гипотезу в этой сессии","Keep hypothesis this session")}
       <small>{journal.length}/{MAX_SCENARIOS}</small>
     </button>
   </>}
   <p className="vc-paper-lab__caution">{say(ru,
     "Это не бэктест и не подтверждённый P&L. Достижение стопа/цели, ликвидация, проскальзывание, funding и гэпы не моделируются. Сценарии не исполняются.",
     "Not a backtest or realized P&L. Stop/target execution, liquidation, slippage, funding and gaps are not modeled. No trade execution.")}</p>
   <div className="vc-paper-lab__journal"><div className="vc-paper-lab__journal-head">
     <strong><ClipboardList size={16}/>{say(ru,"Локальные гипотезы","Session hypotheses")}</strong>
     <input ref={fileInput} type="file" accept=".csv,text/csv" hidden
       aria-label={say(ru,"Выбрать CSV лаборатории VETO","Choose VETO laboratory CSV")}
       onChange={event=>{
         const file=event.currentTarget.files?.[0];
         event.currentTarget.value="";
         if(file)void restoreCsv(file);
       }}/>
     <div className="vc-paper-lab__journal-actions">
       <button type="button" className="vc-paper-lab__import" onClick={()=>fileInput.current?.click()}>
         <FileUp size={15}/>{say(ru,"Импорт CSV","Import CSV")}
       </button>
       {journal.length?<>
       <button type="button" className="vc-paper-lab__download" onClick={exportCsv}>
         <Download size={15}/>{say(ru,"Экспорт CSV","Export CSV")}
       </button>
       <button type="button" onClick={()=>{importRequest.current++;setJournal([]);setExportError(false);setImportError(false);setImportedCount(0);}}> 
         <Trash2 size={15}/>{say(ru,"Очистить","Clear")}
       </button>
       </>:null}
     </div>
   </div>
   {importError?<p className="vc-paper-lab__export-error" role="alert">{say(ru,
     "Импорт отклонён: файл повреждён, не принадлежит VETO Paper Lab или суммы не совпадают с формулами Risk Desk.",
     "Import rejected: invalid VETO Paper Lab file or values differ from Risk Desk calculations.")}</p>:null}
   {importedCount>0?<p className="vc-paper-lab__import-success" role="status">
     {say(ru,"Восстановлено сценариев: ","Restored scenarios: ")}{importedCount}.
     {" "}{say(ru,"Только локальные гипотезы, не сделки.","Local hypotheses only; no trades.")}</p>:null}
   {exportError?<p className="vc-paper-lab__export-error" role="alert">
     {say(ru,"Невозможно выгрузить журнал. Проверьте данные или поддержку скачивания файлов в браузере.",
       "Cannot export the journal. Check the data or browser download support.")}
   </p>:null}
   {journal.length>1?<div className="vc-paper-lab__comparison" role="region" tabIndex={0}
     aria-label={say(ru,"Сравнение гипотетических сценариев","Hypothetical scenario comparison")}>
     <table>
       <caption>{say(ru,"Сравнение предположений, не результатов сделок","Comparing assumptions, not realized trades")}</caption>
       <thead><tr>
         <th scope="col">{say(ru,"Сценарий","Scenario")}</th>
         <th scope="col">{say(ru,"Риск, % капитала","Stop risk, % equity")}</th>
         <th scope="col">{say(ru,"Убыток при стопе","Stop loss")}</th>
         <th scope="col">{say(ru,"Цель после издержек","Target net")}</th>
         <th scope="col">R:R</th>
       </tr></thead>
       <tbody>{journal.map(item=><tr key={item.id}>
         <th scope="row">{item.assumptions.symbol} · {item.assumptions.side} #{item.id}</th>
         <td>{item.result.modeledLossPctEquity.toFixed(2)}%</td>
         <td>−{currency(item.result.worstStopLossUsd)}</td>
         <td>{item.result.netTargetGainUsd<0?"−":"+"}{currency(Math.abs(item.result.netTargetGainUsd))}</td>
         <td>{item.result.rrAfterAssumedCosts}:1</td>
       </tr>)}</tbody>
     </table>
   </div>:null}
   {journal.length?<ol>{journal.map(item=><li key={item.id}>
     <div><b>{item.assumptions.symbol} · {item.assumptions.side}</b>
       <div className="vc-paper-lab__record-actions">
         <button type="button" className="vc-paper-lab__load"
           onClick={event=>{
             loadScenario(item);
             event.currentTarget.closest(".vc-paper-lab")?.scrollIntoView({behavior:"auto",block:"start"});
           }} aria-label={say(ru,"Загрузить сценарий в форму","Load scenario into form")}>
           <Pencil size={15}/><span>{say(ru,"Изменить","Edit")}</span>
         </button>
         <button type="button" onClick={()=>{importRequest.current++;setJournal(prev=>prev.filter(x=>x.id!==item.id));setImportedCount(0);}}
           aria-label={say(ru,"Удалить гипотезу","Remove hypothesis")}><Trash2 size={16}/></button>
       </div>
     </div>
     <span>{say(ru,"Условный объём","Notional")} {currency(item.result.notionalUsd)} ·
       {say(ru," стоп-убыток "," stop risk ")}{currency(item.result.worstStopLossUsd)} ·
       {say(ru," цель "," target ")}{currency(item.result.netTargetGainUsd)}</span>
     <small>{say(ru,"Только гипотеза · не реальный результат","Hypothesis only · not realized performance")}</small>
   </li>)}</ol>:<p>{say(ru,"Нет сохранённых сценариев. Фиктивная статистика доходности не создаётся.",
       "No scenarios kept. No fictional performance history is generated.")}</p>}
   </div>
 </section>;
}
