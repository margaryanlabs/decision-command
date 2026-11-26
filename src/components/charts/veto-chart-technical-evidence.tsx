import {chartTechnicalEvidenceReceipt,type RendererEvidenceContext} from "@/domain/chart-renderer-evidence";
import {chartObjectLabel,type ChartIntelligenceObject} from "@/domain/chart-intelligence";
import type {NativeChartInterval} from "@/domain/chart-native-intervals";
import type {AutoChartResult} from "@/domain/auto-chart-analysis";
import {formatVetoPrice} from "@/domain/veto-price-format";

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
 return <details className="vcp-technical-evidence" data-vcp-technical-evidence={receipt?.state??"WITHHELD"} data-evidence-trade-authorized="false">
   <summary>{ru?"Свечи доказательства":"Evidence candles"} · {receipt?receipt.bars.length:"—"}</summary>
   {!receipt?<p role="status">{ru?"Доказательство недоступно на выбранном срезе.":"Evidence unavailable at this observation."}</p>:<>
     <strong>{chartObjectLabel(receipt.object,ru)} · {formatVetoPrice(receipt.object.price)}</strong>
     <p>{receipt.state==="CANDIDATE"?(ru?"Кандидат изменения структуры, не подтверждённый разворот.":"Structure candidate, not a confirmed reversal."):(ru?"Проверяемые опорные свечи. Не прогноз и не торговый сигнал.":"Verifiable anchor candles. Not a forecast or trade signal.")}</p>
     <small>{receipt.object.source} · {receipt.object.interval.toUpperCase()} · {replaying?"Replay":ru?"Закрытый срез":"Closed snapshot"}</small>
     <small>{ru?"Подтверждение":"Confirmed at"}: {utc(receipt.object.confirmedAt)}</small>
     <div className="vcp-evidence-bars" role="region" aria-label={ru?"Исходные OHLCV":"Source OHLCV"} tabIndex={0}>
       <table><thead><tr><th>UTC</th><th>O</th><th>H</th><th>L</th><th>C</th><th>V</th></tr></thead><tbody>
         {receipt.bars.map(row=><tr key={row.closeTime}><td>{utc(row.closeTime)}</td>{[row.open,row.high,row.low,row.close,row.volume].map((value,i)=><td key={i}>{formatVetoPrice(value)}</td>)}</tr>)}
       </tbody></table>
     </div>
   </>}
 </details>;
}
