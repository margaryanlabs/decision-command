import {lazy,Suspense,useState} from "react";
import type {CopilotProjection,CopilotLocalSnapshot} from "@/domain/veto-copilot-chart-context.mjs";
import {VetoCopilotReference} from "./veto-copilot-reference";
import "./veto-copilot-modes.css";
const VetoAiDialogue=lazy(()=>import("@/components/ai/veto-ai-dialogue").then(m=>({default:m.VetoAiDialogue})));
type Mode="FOLLOW"|"PIN"|"INDEPENDENT";
type Asset="BTCUSDT"|"ETHUSDT"|"SOLUSDT";
const assets:readonly Asset[]=["BTCUSDT","ETHUSDT","SOLUSDT"];
/** One existing chart panel, no additional chart or chat engine. Pin is local
 * to this open panel. Parent remounts at live/replay boundary. */
export function VetoCopilotModes({snapshot,ru,replaying}:{snapshot:CopilotProjection;ru:boolean;replaying:boolean}){
 const [mode,setMode]=useState<Mode>("FOLLOW");
 const [pinned,setPinned]=useState<CopilotLocalSnapshot|null>(null);
 const [asset,setAsset]=useState<Asset|null>(null);
 const tr=(en:string,rus:string)=>ru?rus:en;
 function change(next:Mode){
  if(next===mode)return;
  if(next==="PIN"){if(snapshot.status!=="READY_LOCAL")return;setPinned(snapshot);}
  else setPinned(null);
  if(next!=="INDEPENDENT")setAsset(null);
  setMode(next);
 }
 const effective=mode==="PIN"&&pinned?pinned:snapshot;
 const requestKey=effective.status==="READY_LOCAL"?effective.sliceKey:effective.status;
 return <section className="vcp-context-modes" data-veto-copilot-mode={mode} aria-label="VETO CoPilot">
  <div role="group" className="vcp-mode-controls" aria-label={tr("Research context","Контекст исследования")}>
   <button type="button" aria-pressed={mode==="FOLLOW"} onClick={()=>change("FOLLOW")}>{tr("Follow","Следовать")}</button>
   <button type="button" aria-pressed={mode==="PIN"} disabled={mode!=="PIN"&&snapshot.status!=="READY_LOCAL"} onClick={()=>change("PIN")}>{tr("Pin","Закрепить")}</button>
   <button type="button" aria-pressed={mode==="INDEPENDENT"} onClick={()=>change("INDEPENDENT")}>{tr("Independent","Отдельно")}</button>
  </div>
  {mode==="PIN"&&pinned&&<p role="status">{tr("Pinned snapshot; chart navigation does not update this reference.","Контекст закреплён; переключение графика не меняет этот обзор.")} · {new Date(pinned.scope.anchor_close_ms).toISOString()}</p>}
  {mode!=="INDEPENDENT"?
   <VetoCopilotReference key={mode+":"+requestKey} snapshot={effective} ru={ru}/>:
   replaying?<p role="status">{tr("Independent live research is disabled in Replay.","Независимое текущее исследование отключено в Replay.")}</p>:
   <div className="vcp-independent">
    <p>{tr("Independent VETO AI uses its own Binance.US Spot 1H research. No chart object, replay or portfolio context is sent. Closing this view discards unsaved dialogue.","Отдельный VETO AI использует собственное исследование Binance.US Spot 1H. Объекты графика, Replay и портфель не передаются. При закрытии несохранённый диалог будет потерян.")}</p>
    {asset===null?<div role="group" className="vcp-mode-controls" aria-label={tr("Select research asset","Выберите актив исследования")}>{assets.map(a=><button type="button" key={a} onClick={()=>setAsset(a)}>{a}</button>)}</div>:
     <Suspense fallback={<p role="status">{tr("Loading existing VETO AI…","Загрузка VETO AI…")}</p>}><VetoAiDialogue ru={ru} initialAsset={asset} embedded/></Suspense>}
   </div>}
  <small>{tr("Native Ask below always follows the current chart.","Локальный Ask ниже всегда следует за текущим графиком.")}</small>
 </section>;
}
