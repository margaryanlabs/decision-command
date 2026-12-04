import {chartTechnicalEvidenceReceipt,type RendererEvidenceContext} from "@/domain/chart-renderer-evidence";
import {chartObjectLabel,type ChartIntelligenceObject} from "@/domain/chart-intelligence";
import type {NativeChartInterval} from "@/domain/chart-native-intervals";
import type {AutoChartResult} from "@/domain/auto-chart-analysis";
import {formatVetoPrice} from "@/domain/veto-price-format";
import {chartVisualScoreBreakdown,evidenceLifecycleLabel} from "@/domain/chart-visual-priority";

type Props<I extends NativeChartInterval>={
 result:AutoChartResult;context:RendererEvidenceContext<I>;registry:readonly ChartIntelligenceObject<I>[];
 selectedId:string|null;visibleClose:number|null;trusted:boolean;ru:boolean;replaying:boolean;
};
const utc=(stamp:number)=>new Date(stamp).toISOString().slice(0,19).replace("T"," ")+" UTC";

/** No decision/scenario creation here. Both terminal renderers and research
 * use the same exact source receipt, independent of account or trade access. */
export function VetoChartTechnicalEvidence<I extends NativeChartInterval>(props:Props<I>){
 const {ru,selectedId,replaying}=props;
 if(!selectedId)return null;
 const receipt=chartTechnicalEvidenceReceipt(props);
 const priority=receipt?chartVisualScoreBreakdown(receipt.object.priority,props.visibleClose===props.result.lastCloseTime):null;
 const factorLabels={recency:ru?"Актуальность":"Recency",confirmations:ru?"Опорные подтверждения":"Anchor confirmations",structural:ru?"Роль структуры":"Structural relevance",proximity:ru?"Близость цены":"Price proximity",quality:ru?"Состояние объекта":"Object state"};
 return <details className="vcp-technical-evidence" data-vcp-technical-evidence={receipt?.state??"WITHHELD"} data-evidence-trade-authorized="false">
   <summary>{ru?"Свечи доказательства":"Evidence candles"} · {receipt?receipt.bars.length:"—"}</summary>
   {!receipt?<p role="status">{ru?"Доказательство недоступно на выбранном срезе.":"Evidence unavailable at this observation."}</p>:<>
     <strong>{chartObjectLabel(receipt.object,ru)} · {formatVetoPrice(receipt.object.price)}</strong>
     <p>{receipt.state==="CANDIDATE"?(ru?"Кандидат изменения структуры, не подтверждённый разворот.":"Structure candidate, not a confirmed reversal."):(ru?"Проверяемые опорные свечи. Не прогноз и не торговый сигнал.":"Verifiable anchor candles. Not a forecast or trade signal.")}</p>
     <small>{receipt.object.symbol} · {receipt.object.source} · {receipt.object.interval.toUpperCase()} · {replaying?"Replay":ru?"Закрытый срез":"Closed snapshot"}</small>
     <small>{ru?"Подтверждение":"Confirmed at"}: {utc(receipt.object.confirmedAt)}</small>
     {props.visibleClose!==null&&<small>{ru?"Видимый срез":"Visible snapshot"}: {utc(props.visibleClose)}</small>}
     {receipt.object.band&&<small>{ru?"Диапазон опор":"Anchor range"}: {formatVetoPrice(receipt.object.band[0])} – {formatVetoPrice(receipt.object.band[1])}</small>}
     <section data-vcd-evidence-focus="selected" aria-label={ru?"Визуальный приоритет":"Visual priority"}>
       <strong>{ru?"Почему выделен":"Why highlighted"}</strong>
       <p>{ru?"Объект выбран пользователем. Это приоритет отображения, а не подтверждение сделки.":"You selected this object. This is display priority, not trade confirmation."}</p>
       {priority&&<><small>{ru?"Базовый визуальный балл":"Base display score"}: {priority.score.toFixed(1)} / 100</small>
         <dl>{priority.components.map(item=><div key={item.key}><dt>{factorLabels[item.key]}</dt><dd>{item.points.toFixed(1)} / {item.maximum}</dd></div>)}</dl>
         <small>{ru?"Не вероятность движения цены. Не включает адаптивный бюджет экрана и подсветку.":"Not a probability of price movement. Excludes adaptive screen budget and highlight styling."}</small></>}
       {!priority&&<small>{ru?"Балл текущего среза не переносится на исторический вид.":"Current-snapshot score is not projected onto a historical view."}</small>}
       <small>{ru?"Метод":"Method"}: {receipt.object.algorithm}</small>
       <small>{ru?"Состояние":"State"}: {evidenceLifecycleLabel(receipt.object.kind,receipt.object.state,ru)??(receipt.object.state==="ACTIVE"?(ru?"Активен":"Active"):receipt.object.state==="CONFIRMED"?(ru?"Подтверждён":"Confirmed"):receipt.object.state==="CANDIDATE"?(ru?"Кандидат":"Candidate"):receipt.object.state)}</small>
       <small>{ru?"Подсветка не подтверждает тест или ретест.":"Highlighting does not establish a test or retest."}</small>
     </section>
     <div className="vcp-evidence-bars" role="region" aria-label={ru?"Исходные OHLCV":"Source OHLCV"} tabIndex={0}>
       <table><thead><tr><th>UTC</th><th>O</th><th>H</th><th>L</th><th>C</th><th>V</th></tr></thead><tbody>
         {receipt.bars.map(row=><tr key={row.closeTime}><td>{utc(row.closeTime)}</td>{[row.open,row.high,row.low,row.close,row.volume].map((value,i)=><td key={i}>{formatVetoPrice(value)}</td>)}</tr>)}
       </tbody></table>
     </div>
   </>}
 </details>;
}
