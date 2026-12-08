import type {ExactCandleEvidence} from "@/domain/veto-exact-candle-evidence";
const utc=(ms:number)=>{const d=new Date(ms);return Number.isFinite(d.getTime())?d.toISOString():String(ms)+" ms";};
/** Exact values from the admitted in-memory series, not provider attestation. */
export function VetoExactCandleEvidence({bar,source,ru,label}:{bar:ExactCandleEvidence|null;source:string;ru:boolean;label:string}){
 return <details data-veto-exact-candle-evidence>
  <summary>{label}</summary>
  {bar?<><small>{source} · {ru?"Закрытая свеча · UTC":"Closed candle · UTC"}</small>
   <dl className="veto-range-metrics" style={{overflowWrap:"anywhere"}}>
    <dt>{ru?"Открытие UTC":"Open time UTC"}</dt><dd>{utc(bar.openTime)}</dd>
    <dt>{ru?"Закрытие UTC":"Close time UTC"}</dt><dd>{utc(bar.closeTime)}</dd>
    <dt>OPEN</dt><dd>{String(bar.open)}</dd><dt>HIGH</dt><dd>{String(bar.high)}</dd>
    <dt>LOW</dt><dd>{String(bar.low)}</dd><dt>CLOSE</dt><dd>{String(bar.close)}</dd>
    <dt>{ru?"Объём · базовые ед.":"Volume · base units"}</dt><dd>{String(bar.volume)}</dd>
   </dl>
   <small>{ru?"Числа из локального проверенного среза; не подпись биржи.":"Values from the admitted local slice; not an exchange signature."}</small>
  </>:<p role="status">{ru?"Точная свеча недоступна.":"Exact candle unavailable."}</p>}
 </details>;
}
