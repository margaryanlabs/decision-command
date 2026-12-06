import {useMemo,useState} from "react";
import type {ChartContext} from "@/domain/chart-intelligence";
import type {CopilotProjection} from "@/domain/veto-copilot-chart-context.mjs";
import {prepareIntelligenceFusion,answerIntelligenceFusion} from "@/domain/veto-copilot-eye-context.mjs";
import {intelligenceDisplayLabel} from "@/domain/veto-intelligence-display.mjs";
/** Native local projection only: no EYE server fetch, no synthetic macro receipt. */
export function MobileIntelligenceFusion({context,projection,ru}:{context:ChartContext;projection:CopilotProjection;ru:boolean}){
 const tr=(en:string,r:string)=>ru?r:en;
 const [expanded,setExpanded]=useState(false);
 const prepared=useMemo(()=>prepareIntelligenceFusion(context,projection),[context,projection]);
 const fusion=prepared(null,Date.now());
 const answer=expanded&&fusion.status==="LOCAL_REFERENCE"?answerIntelligenceFusion(context,projection,null,Date.now(),ru):null;
 return <section className="mobile-fusion vcp-action-preview" data-mobile-intelligence-fusion={fusion.status}>
 <header><strong>VETO Intelligence</strong><small>{tr("Combined evidence · local reference","Объединённые доказательства · локальный обзор")}</small></header>
 {fusion.status!=="LOCAL_REFERENCE"?<p role="status">{tr("Verified chart slice unavailable.","Подтверждённый срез графика недоступен.")}</p>:<>
 <dl className="mobile-fusion-metrics"><div><dt>AutoCharts</dt><dd>{fusion.ac.objectCount}</dd><small>{tr("Admitted objects","Допущенные объекты")}</small></div><div><dt>AutoAnalysis</dt><dd>{intelligenceDisplayLabel(fusion.aa.direction,ru)}</dd><small>{fusion.aa.swingState??"—"}</small></div><div><dt>Market Analysis</dt><dd>—</dd><small>{context.replaying?tr("Excluded in Replay","Исключено в Replay"):tr("EYE reference not connected","Контекст EYE не подключён")}</small></div></dl>
 <small>{tr("AC and AA share candles. No independent confirmation or trade signal.","AC и AA используют общие свечи. Нет независимого подтверждения или торгового сигнала.")}</small>
 <button type="button" aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)}>{tr("Explain combined evidence","Объяснить объединённые доказательства")}</button>
 {answer&&<div className="mobile-fusion-explanation"><strong>{answer.conclusion}</strong>{answer.evidence.map((line,i)=><small key={i}>{line}</small>)}<small>{answer.limitations}</small></div>}
 </>}
 </section>;
}
