import React from "react";
import {correlationGeometry,historicalPathGeometry} from "./eye-research-visuals.mjs";
export function CorrelationScale({window,ru}){
 const g=correlationGeometry(window);if(!g)return null;
 return <div className="eye-correlation-scale" aria-hidden="true"><div className="eye-correlation-track"><span className="eye-correlation-zero"/><span className="eye-correlation-value" data-direction={g.direction} style={{left:g.left+"%",width:g.width+"%"}}/><span className="eye-correlation-marker" style={{left:g.position+"%"}}/></div><div className="eye-correlation-labels"><span>−1</span><span>0</span><span>+1</span></div></div>;
}
const styles=["","5 3","2 3","8 3 2 3","1 4"];
export function HistoricalPaths({report,ru}){
 const g=historicalPathGeometry(report);if(!g)return null;
 const t=(en,r)=>ru?r:en,fmt=v=>new Intl.NumberFormat(ru?"ru":"en",{maximumFractionDigits:2,signDisplay:"exceptZero"}).format(v)+"%";
 return <figure className="eye-path-chart"><figcaption>{t("Observed historical paths · 0–24h","Наблюдаемые исторические траектории · 0–24ч")}</figcaption><svg viewBox="0 0 292 148" role="img" aria-label={t("Historical percentage changes on one common scale, not a forecast","Исторические изменения в процентах на общей шкале, не прогноз")}>
 <line x1="42" x2="270" y1={g.zero} y2={g.zero} className="eye-path-zero"/>
 <text x="38" y="12" textAnchor="end">{fmt(g.max)}</text><text x="38" y={g.zero+3} textAnchor="end">0%</text><text x="38" y="122" textAnchor="end">{fmt(g.min)}</text>
 {[0,4,12,24].map(h=><g key={h}><line className="eye-path-grid" x1={42+h*9.5} x2={42+h*9.5} y1="12" y2="122"/><text x={42+h*9.5} y="140" textAnchor="middle">{h}h</text></g>)}
 {g.series.map((s,i)=><polyline key={s.id} className="eye-path-line" data-series={i} strokeDasharray={styles[i]} points={s.points.map(p=>p.join(",")).join(" ")} fill="none"/>)}
 </svg><div className="eye-path-legend">{g.series.map((s,i)=><span key={s.id}><svg viewBox="0 0 28 10" aria-hidden="true"><line x1="0" x2="28" y1="5" y2="5" className="eye-path-line" data-series={i} strokeDasharray={styles[i]}/></svg>{new Date(s.id).toISOString().slice(0,10)}</span>)}</div><small>{t("Observed episodes only; shared zero baseline. No extrapolation or probability.","Только наблюдаемые эпизоды; общая нулевая база. Без экстраполяции и вероятности.")}</small></figure>;
}
