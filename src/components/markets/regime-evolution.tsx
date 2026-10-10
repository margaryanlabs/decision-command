import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Activity, ArrowRight, BarChart3, Clock3, Database, Layers3, ShieldAlert } from "lucide-react";
import {
  CartesianGrid, Cell, ResponsiveContainer, Scatter, ScatterChart,
  Tooltip, XAxis, YAxis,
} from "recharts";
import { useMarketStateTimeline } from "@/data/intelligence/use-market-state-timeline";
import {
  MARKET_STATE_ORDINAL,
  type HistoricalMarketState,
  type MarketStateTimelinePoint,
  type MarketTimelineWindow,
} from "@/domain/market-state-timeline";
import { useI18n } from "@/lib/i18n";
import "./regime-evolution.css";

type ChartMode = "states" | "quality";
const STATE_ORDER: readonly HistoricalMarketState[] = ["NO_DATA","OBSERVE","WAIT","READY","VETO"];
const COLORS: Record<HistoricalMarketState,string> = {
  NO_DATA:"#737d89", OBSERVE:"#b6a1c5", WAIT:"#eab98d", READY:"#95c9ae", VETO:"#fb7768",
};
const LOCAL_UTC = (timestamp:number,ru:boolean) => new Date(timestamp).toLocaleTimeString(
  ru?"ru-RU":"en-US",{timeZone:"UTC",hour:"2-digit",minute:"2-digit",second:"2-digit"},
)+" UTC";

function ChartTooltip({active,payload,ru,mode}:{
  active:boolean | undefined;payload:readonly {payload?:Record<string,unknown>}[] | undefined;
  ru:boolean;mode:ChartMode;
}){
  const point=payload?.[0]?.payload;
  if(!active||!point||typeof point['at']!=="number")return null;
  return <div className="veto-regime-tooltip">
    <strong>{LOCAL_UTC(point['at'],ru)}</strong>
    {mode==="states"?<span>{String(point['state']??"—")}</span>:
      <span>{String(point['metric']??"—")} · {typeof point['value']==="number"?point['value'].toFixed(1):"—"}/100</span>}
    <small>{ru?"Наблюдение, не торговая рекомендация":"Observation, not a trading recommendation"}</small>
  </div>;
}

/**
 * Read-only historical market-state transitions from an existing RLS-public
 * relation. A market READY state is NOT a trade approval.
 */
export function RegimeEvolution({symbol}:{symbol:string}){
  const {locale}=useI18n(),ru=locale==="ru";
  const [windowMinutes,setWindowMinutes]=useState<MarketTimelineWindow>(60);
  const [mode,setMode]=useState<ChartMode>("states");
  const {points,counts,lastObservedAt,sourceCapped,transport,now}=useMarketStateTimeline(symbol,windowMinutes);
  const start=now-windowMinutes*60_000;
  const current=lastObservedAt!==null&&now-lastObservedAt<=5*60_000;
  const stateDots=points.map(point=>({...point,y:MARKET_STATE_ORDINAL[point['state']]}));
  const qualityDots=points.filter(point=>point.quality!==null).map(point=>({
    id:point.id+"-quality",at:point['at'],value:point.quality!,metric:ru?"Качество данных":"Data quality",
  }));
  const safetyDots=points.filter(point=>point.safety!==null).map(point=>({
    id:point.id+"-safety",at:point['at'],value:point.safety!,metric:"Safety",
  }));
  const available=mode==="states"?stateDots.length:qualityDots.length+safetyDots.length;
  const dataPoints=points.length;
  return <section className="veto-regime" aria-label={ru?"Хронология рынка из реального журнала":"Market evolution from real event ledger"}>
    <div className="veto-regime__head">
      <div className="min-w-0">
        <div className="veto-regime__kicker"><Activity size={16}/> VETO / MARKET REGIME EVOLUTION <span>·</span> {symbol}</div>
        <h2>{ru?"Рынок меняется. Мы показываем, как.":"Watch the regime change."}</h2>
        <p>{ru?"Реальные переходы состояний из журнала основного VETO Worker. Каждая точка — отдельная запись с меткой времени. Не котировки, не сделки и не прогноз."
          :"Actual market-state transitions from VETO's primary worker journal. Every dot is a timestamped record, not a price, trade or forecast."}</p>
      </div>
      <div className="veto-regime__source" data-current={current}>
        <span><i/>{current?(ru?"ЖУРНАЛ ОБНОВЛЯЕТСЯ":"JOURNAL RECENT"):(ru?"ИСТОРИЧЕСКИЙ СРЕЗ":"HISTORICAL SNAPSHOT")}</span>
        <strong>{dataPoints}</strong>
        <small>{ru?"загруженных событий":"loaded events"}</small>
      </div>
    </div>
    <div className="veto-regime__toolbar">
      <div role="group" aria-label={ru?"Период истории":"History window"}>
        {([60,360] as const).map(value=><button key={value} type="button"
          aria-pressed={windowMinutes===value} onClick={()=>setWindowMinutes(value)}>
          {value===60?"1H":"6H"}</button>)}
      </div>
      <div role="group" aria-label={ru?"Тип графика":"Chart type"}>
        <button type="button" aria-pressed={mode==="states"} onClick={()=>setMode("states")}><Layers3 size={14}/>{ru?"Состояния":"States"}</button>
        <button type="button" aria-pressed={mode==="quality"} onClick={()=>setMode("quality")}><BarChart3 size={14}/>{ru?"Качество":"Quality"}</button>
      </div>
    </div>
    <div className="veto-regime__plot">
      <div className="veto-regime__plot-header">
        <div><strong>{mode==="states"?(ru?"Карта переходов состояний":"State transition map"):(ru?"Качество измерений":"Source quality observations")}</strong>
          <span>{ru?"Горизонтальная ось — фактическое время UTC":"X-axis shows actual UTC time"}</span>
        </div>
        <span>{lastObservedAt!==null?LOCAL_UTC(lastObservedAt,ru):"—"}</span>
      </div>
      {available>0?<div className="veto-regime__chart" role="img" aria-label={mode==="states"?
        (ru?"Точечная хронология переходов READY WAIT OBSERVE VETO NO DATA":"Observed market-state event scatter plot"):
        (ru?"Точечная хронология качества данных и safety score":"Observed source quality and safety score scatter plot")}>
        <ResponsiveContainer width="100%" height="100%">
          <ScatterChart margin={{top:15,right:17,bottom:12,left:0}}>
            <CartesianGrid stroke="rgba(255,255,255,.09)" strokeDasharray="3 8"/>
            <XAxis type="number" dataKey="at" domain={[start,now]} scale="time"
              tick={{fill:"#9ba6b2",fontSize:10}} tickFormatter={value=>new Date(Number(value)).toLocaleTimeString(ru?"ru-RU":"en-US",{timeZone:"UTC",hour:"2-digit",minute:"2-digit"})}
              axisLine={false} tickLine={false} minTickGap={35}/>
            <YAxis type="number" dataKey={mode==="states"?"y":"value"}
              domain={mode==="states"?[0,4]:[0,100]}
              ticks={mode==="states"?[0,1,2,3,4]:[0,25,50,75,100]}
              tickFormatter={value=>mode==="states"?(STATE_ORDER[Number(value)]??"—"):String(value)}
              tick={{fill:"#b3bdc6",fontSize:10}} axisLine={false} tickLine={false}
              width={mode==="states"?74:34}/>
            <Tooltip cursor={{stroke:"rgba(255,255,255,.27)",strokeDasharray:"4 4"}}
              content={({active,payload})=><ChartTooltip active={active} payload={payload as readonly {payload?:Record<string,unknown>}[]} ru={ru} mode={mode}/>}/>
            {mode==="states"
              ?<Scatter name="Market State" data={stateDots} isAnimationActive={false}>
                {stateDots.map(p=><Cell key={p.id} fill={COLORS[p.state]}/>)}
              </Scatter>
              :<>
                <Scatter name="Data quality" data={qualityDots} fill="#fb7968" isAnimationActive={false}/>
                <Scatter name="Safety score" data={safetyDots} fill="#96beaa" isAnimationActive={false}/>
              </>}
          </ScatterChart>
        </ResponsiveContainer>
      </div>:<div className="veto-regime__empty" role="status"><ShieldAlert size={25}/>
        <strong>{transport==="CONNECTING"?(ru?"Загружаем подтверждённую историю":"Loading source-backed history"):(ru?"Нет доступных точек графика":"No eligible chart observations")}</strong>
        <p>{ru?"Не подставляем вымышленные точки или нулевые значения.":"Missing evidence is not replaced with synthetic dots or zeros."}</p>
      </div>}
      <div className="veto-regime__legend">
        {mode==="states"?STATE_ORDER.map(state=><span key={state}><i style={{background:COLORS[state]}}/>{state.replaceAll("_"," ")}</span>):
          <><span><i style={{background:"#fb7968"}}/>{ru?"Качество данных":"Data quality"}</span><span><i style={{background:"#96beaa"}}/>Safety</span></>}
      </div>
    </div>
    {points.length>0&&<div className="veto-regime__distribution">
      <div className="veto-regime__distribution-label"><span><Database size={14}/>{ru?"СОСТАВ НАБЛЮДЕНИЙ":"OBSERVATION MIX"}</span><small>{ru?"Доля записей, НЕ доля времени":"Share of records, NOT elapsed time"}</small></div>
      <div className="veto-regime__distribution-bars">
        {STATE_ORDER.map(state=>{
          const count=counts[state],part=100*count/dataPoints;
          return <div key={state} className="veto-regime__distribution-row">
            <div><span>{state.replaceAll("_"," ")}</span><b>{count} · {part.toFixed(1)}%</b></div>
            <div><span style={{width:part+"%",background:COLORS[state]}}/></div>
          </div>;
        })}
      </div>
    </div>}
    <footer className="veto-regime__foot">
      <div><Clock3 size={15}/><span>{ru?"Последнее событие":"Latest event"}: {lastObservedAt!==null?LOCAL_UTC(lastObservedAt,ru):"—"} · {transport}{sourceCapped?(ru?" · ЛИМИТ ВЫБОРКИ":" · SAMPLE CAPPED"):""}</span></div>
      <Link to="/history-lab">{ru?"Историческая лаборатория":"Historical Decision Lab"}<ArrowRight size={15}/></Link>
    </footer>
    <p className="veto-regime__limitation">{ru
      ?"READY означает состояние рынка, а не разрешение на открытие позиции. Точки отражают только сохранённые переходы; между ними состояние не восстанавливается. При лимите выборки статистика охватывает лишь загруженные записи."
      :"READY is a market-state observation, not permission to trade. Dots show only recorded transitions; no intermediate state is inferred. If the page is capped, counts cover loaded records only."}</p>
  </section>;
}
