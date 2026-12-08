import {useState} from "react";
import {catalog} from "@/domain/veto-sentinel-chart-reference.mjs";
import {atlasSentinelPairEvidence} from "@/domain/veto-atlas-sentinel-evidence";
import type {EyeCrossMarketRelationship} from "@/domain/eye-cross-market-relationship";
import "./veto-atlas-sentinel.css";

export function VetoAtlasSentinelEvidence({ru,base,relations,now}:{ru:boolean;base:string;relations:readonly EyeCrossMarketRelationship[];now:number}){
 const [open,setOpen]=useState(false);
 const candidates=relations.filter(v=>v.base===base).map(v=>atlasSentinelPairEvidence(v,base,v.peer,now)).flatMap(v=>v.reference?[v.reference]:[]).sort((a,b)=>b.observedAt-a.observedAt||a.peer.localeCompare(b.peer)).slice(0,8);
 const fmt=(v:number|null)=>v===null?"—":v.toFixed(3);
 const time=(v:number)=>new Date(v).toISOString().slice(0,19).replace("T"," ")+" UTC";
 return <details id="atlas-sentinel-evidence" className="atlas-sentinel" open={open} onToggle={e=>setOpen(e.currentTarget.open)} data-sentinel-evidence-readiness>
  <summary>{ru?"SENTINEL · Допуск доказательств":"SENTINEL · Evidence readiness"}</summary>
  {open&&<>
   <p>{ru?"Диагностика этого интерфейса, не аттестация сервера. Ни один компонент не получает подтверждение на основании обычной статистики Eye.":"Readiness of this interface, not server attestation. Ordinary Eye statistics do not admit any Sentinel component."}</p>
   <dl className="atlas-sentinel-range">{catalog.map(c=><div key={c.id}><dt>{c.id} · {ru?c.ru:c.en}</dt><dd>{ru?"Не допущен":"Not admitted"}</dd></div>)}</dl>
   <h3>{ru?"Связи выбранного рынка · отдельное доказательство":"Selected market relationships · separate evidence"}</h3>
   <p>{ru?"Используются только недавние результаты Relationship Lab для текущего базового инструмента. Не MCI, не причинность и не вероятность заражения.":"Only recent Relationship Lab results for the current base instrument. Not MCI, causality or contagion probability."}</p>
   {candidates.length?candidates.map(v=><article className="atlas-sentinel-boundary" key={v.peer}><div><strong>{v.base} / {v.peer} · Hyperliquid perpetual</strong><dl className="atlas-sentinel-range"><div><dt>r · 24h · n={v.recent.samples}</dt><dd>{fmt(v.recent.correlation)}</dd></div><div><dt>r · {ru?"предыдущие":"previous"} 24h · n={v.previous.samples}</dt><dd>{fmt(v.previous.correlation)}</dd></div><div><dt>Δr</dt><dd>{fmt(v.difference24h)}</dd></div><div><dt>{ru?"Совместные снижения · 24ч":"Joint declines · 24h"}</dt><dd>{v.recent.jointDown? v.recent.jointDown.count+"/"+v.recent.samples+" · "+(100*v.recent.jointDown.frequency).toFixed(1)+"%":"—"}</dd></div><div><dt>{ru?"Совместные снижения · предыдущие 24ч":"Joint declines · previous 24h"}</dt><dd>{v.previous.jointDown? v.previous.jointDown.count+"/"+v.previous.samples+" · "+(100*v.previous.jointDown.frequency).toFixed(1)+"%":"—"}</dd></div></dl><small>{ru?"Измерено":"Measured"}: {time(v.observedAt)} · {ru?"Последнее закрытие":"Last close"}: {time(v.lastAlignedCloseAt)}</small></div></article>):<p role="status">{ru?"Нет актуальных измерений. Откройте Relationship Lab и выполните сравнение.":"No current measurements. Open Relationship Lab and compare a pair."}</p>}
   <a href="#atlas-relationship-lab" className="vi-action">{ru?"Перейти к Relationship Lab":"Open Relationship Lab"}</a>
   <p>{ru?"Совместные снижения — доля часов, когда обе доходности отрицательны, а не вероятность будущего падения. Для допуска MCI нужны проверенные исходные квитанции и права на данные. Для SRI необходима независимая калибровка.":"Joint declines are the fraction of hours with two negative returns, not a forecast probability. MCI requires verified constituent receipts and data rights. SRI requires independent calibration."}</p>
  </>}
 </details>;
}
