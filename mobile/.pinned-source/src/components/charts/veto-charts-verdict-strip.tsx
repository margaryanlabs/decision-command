import { ArrowUpRight, Compass, GitBranch, ShieldCheck } from "lucide-react";
import type { AutoChartResult } from "@/domain/auto-chart-analysis";
import type { ChartStructure } from "@/domain/veto-charts-structure";
import "./veto-charts-v9.css";

const fmt=(value:number|null|undefined)=>value==null||!Number.isFinite(value)?"—":
  new Intl.NumberFormat("en-US",{maximumFractionDigits:value<10?4:value<100?3:2}).format(value);
export function VetoChartsVerdictStrip({
  ru,result,structure,ready,replaying,symbol,interval,onInspect,
}:{
  ru:boolean;
  result:AutoChartResult;
  structure:ChartStructure;
  ready:boolean;
  replaying:boolean;
  symbol:string;
  interval:string;
  onInspect:()=>void;
}){
  const support=ready?result.supports[0]??null:null;
  const resistance=ready?result.resistances[0]??null:null;
  const up=ready&&result.direction==="UP";
  const down=ready&&result.direction==="DOWN";
  const thesis=!ready?(ru?"Источник не подтверждён":"Unverified source"):
    up?(ru?"Восходящий уклон":"Upward market bias"):
    down?(ru?"Нисходящий уклон":"Downward market bias"):
    (ru?"Диапазон · ожидание":"Range · unresolved");
  const key=down?resistance:up?support:resistance??support;
  const lastEvent=ready&&structure.status==="READY"?structure.events.at(-1):null;
  const event=lastEvent?(lastEvent.kind.startsWith("SHIFT")?"SHIFT? ":"BOS ")+
    (lastEvent.kind.endsWith("UP")?"UP":"DOWN"):"—";
  const subline=!ready?(ru?"Без вымышленных уровней":"No invented price levels"):
    (replaying?(ru?"TIME MACHINE · ": "REPLAY · "):"")+
    symbol+" · "+interval.toUpperCase()+" · "+(ru?"Закрытые свечи":"Closed bars");
  return <section className="v9-verdict-strip" aria-label={ru?"Сводка рыночной структуры":"Market verdict"}>
    <div className="v9-verdict-main">
      <span className="v9-verdict-eyebrow"><Compass size={13}/> VETO / MARKET VERDICT</span>
      <strong>{thesis}</strong><small>{subline}</small>
    </div>
    <div className="v9-verdict-facts">
      <div><span>{ru?"КЛЮЧЕВОЙ УРОВЕНЬ":"KEY LEVEL"}</span><strong>{fmt(key?.price)}</strong>
        <small>{key?.kind==="support"?(ru?"Поддержка":"Support"):key?.kind==="resistance"?(ru?"Сопротивление":"Resistance"):"—"}</small></div>
      <div><span>{ru?"ПОДДЕРЖКА":"SUPPORT"}</span><strong>{fmt(support?.price)}</strong>
        <small>{ru?"Подтверждённые экстремумы":"Confirmed pivots"}</small></div>
      <div><span>{ru?"ПОСЛЕДНЕЕ СОБЫТИЕ":"LATEST EVENT"}</span><strong>{event}</strong>
        <small>{lastEvent?new Date(lastEvent.time).toLocaleString(ru?"ru-RU":"en-US",{
          day:"numeric",month:"short",timeZone:"UTC"}):ru?"Нет подтверждённого BOS":"No confirmed BOS"}</small></div>
    </div>
    <button className="v9-verdict-open" type="button" onClick={onInspect}>
      {ru?"РАЗОБРАТЬ АНАЛИЗ":"EXPLORE EVIDENCE"} <ArrowUpRight size={14}/>
    </button>
  </section>;
}
