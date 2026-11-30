import {useEffect,useState} from "react";
import {Activity,ArrowUpRight,Clock3,GitCompareArrows,ShieldCheck} from "lucide-react";
import type {EyePulsePeer} from "@/domain/eye-market-pulse";
import {
  verifyEyeCrossMarketRelationship,
  type EyeCrossMarketRelationship,type EyeRelationWindow
} from "@/domain/eye-cross-market-relationship";

type LoadState="idle"|"loading"|"ready"|"error";
const time=(n:number,ru:boolean)=>new Date(n).toLocaleString(ru?"ru-RU":"en-GB",{
  timeZone:"UTC",day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"
})+" UTC";
function magnitude(r:number,ru:boolean){
  const absolute=Math.abs(r);
  if(absolute>=0.7)return ru?"Сильная линейная связь":"Strong linear co-movement";
  if(absolute>=0.35)return ru?"Умеренная линейная связь":"Moderate linear co-movement";
  return ru?"Слабая линейная связь":"Weak linear co-movement";
}
function Coefficient({item,ru,label}:{item:EyeRelationWindow;ru:boolean;label:string}){
  const r=item.correlation;
  return <div className="vel-rel-coefficient" data-state={item.status}>
    <div className="vel-rel-coefficient-head"><span>{label}</span>
      <strong>{r!==null?(r>=0?"+":"")+r.toFixed(3):"—"}</strong>
    </div>
    <div className="vel-rel-axis" aria-hidden="true">
      <span>-1</span><span>0</span><span>+1</span>
      {r!==null?<i style={{left:(r+1)*50+"%"}}/>:null}
    </div>
    <small>{r!==null?magnitude(r,ru):
      item.status==="ZERO_VARIANCE"?
      (ru?"Корреляция не определена: отсутствует вариация":"Undefined: one series has no variation"):
      (ru?"Недостаточно непрерывных часовых данных":"Insufficient continuous hourly data")}
      {" · n="+item.samples}</small>
  </div>;
}
export function VetoEyeRelationshipLab({
  ru,base,peers,available,onMeasured
}:{
  ru:boolean;base:string;peers:EyePulsePeer[];available:boolean;
  onMeasured?:(relationship:EyeCrossMarketRelationship)=>void;
}){
  const [opened,setOpened]=useState(false);
  const [choice,setChoice]=useState<string|null>(null);
  const [revision,setRevision]=useState(0);
  const [state,setState]=useState<LoadState>("idle");
  const [result,setResult]=useState<EyeCrossMarketRelationship|null>(null);
  const peer=peers.some(item=>item.symbol===choice)?choice:(peers[0]?.symbol??null);
  useEffect(()=>{
    if(!opened||!available||!peer){setResult(null);setState("idle");return;}
    let active=true;
    const controller=new AbortController();
    setResult(null);setState("loading");
    void (async()=>{
      try{
        const url="/api/eye-cross-market-relationship?base="+encodeURIComponent(base)+
          "&peer="+encodeURIComponent(peer);
        const response=await fetch(url,{cache:"no-store",
          signal:AbortSignal.any([controller.signal,AbortSignal.timeout(11000)])});
        if(!response.ok)throw Error("RELATION_UNAVAILABLE");
        const data:unknown=await response.json();
        const verified=verifyEyeCrossMarketRelationship(data,base,peer,Date.now());
        if(active&&!controller.signal.aborted){
          setResult(verified&&verified.status!=="UNAVAILABLE"?verified:null);
          setState(verified&&verified.status!=="UNAVAILABLE"?"ready":"error");
          if(verified&&verified.status!=="UNAVAILABLE")onMeasured?.(verified);
        }
      }catch{
        if(active&&!controller.signal.aborted)setState("error");
      }
    })();
    return()=>{active=false;controller.abort();};
  },[opened,available,base,peer,revision,onMeasured]);
  return <section className="vel-rel-root" aria-label={ru?"Исследование связей между крипторынками":"Cross-market relationship research"}>
    <div className="vel-rel-title">
      <div className="vel-rel-title-label">
        <span className="vel-rel-kicker"><GitCompareArrows size={15} aria-hidden="true"/> VETO / RELATIONSHIP LAB</span>
        <h3>{ru?"Как связаны движения рынков?":"How are these markets moving together?"}</h3>
        <p>{ru?"Реальное сопоставление часовых доходностей двух контрактов — не сравнение двух случайных цен и не доказательство причинности.":"Aligned hourly returns for two actual contracts, not a comparison of arbitrary prices or a causal claim."}</p>
      </div>
      <button type="button" className="vel-rel-toggle" aria-expanded={opened}
        onClick={()=>setOpened(v=>!v)} disabled={!available||!peer}>
        {opened?(ru?"Скрыть исследование":"Collapse research"):(ru?"Исследовать связь":"Explore relationship")}
        <ArrowUpRight size={15} aria-hidden="true"/>
      </button>
    </div>
    {opened?<div className="vel-rel-body">
      <div className="vel-rel-pair-row">
        <div className="vel-rel-pair-badge"><span>{ru?"Базовый актив":"Base asset"}</span><strong>{base}</strong></div>
        <span className="vel-rel-pair-x" aria-hidden="true">×</span>
        <div className="vel-rel-pair-choose">
          <label htmlFor="vel-rel-peer">{ru?"Сравнить с":"Compare with"}</label>
          <select id="vel-rel-peer" value={peer??""}
            onChange={event=>setChoice(event.target.value)}>
            {peers.map(p=><option key={p.symbol} value={p.symbol}>{p.symbol}</option>)}
          </select>
        </div>
        <span className="vel-rel-venue">HYPERLIQUID / PERPETUAL</span>
      </div>
      {state==="loading"?<div className="vel-rel-state" role="status">
        <Activity size={15} aria-hidden="true"/>{ru?"Сопоставляем закрытые часовые свечи…":"Aligning closed hourly candles…"}
      </div>:null}
      {state==="error"?<div className="vel-rel-state" role="status">
        {ru?"Нет достаточных достоверных данных для сравнения.":"Insufficient verified history for this pair."}
        <button type="button" onClick={()=>setRevision(n=>n+1)}>{ru?"Повторить":"Retry"}</button>
      </div>:null}
      {state==="ready"&&result?<div className="vel-rel-observations">
        <div className="vel-rel-evidence-head">
          <span><Clock3 size={13} aria-hidden="true"/>
            {result.lastAlignedCloseAt?time(result.lastAlignedCloseAt,ru):"—"}
          </span>
          <span>{ru?"Статистика доходностей":"Return statistics"}</span>
        </div>
        {result.windows.recent24h.correlation!==null?<div className="vel-rel-link-graph"
          aria-label={(ru?"Наблюдаемая связь часовых доходностей: ":"Measured hourly-return relationship: ")+
            base+" / "+peer}>
          <div className="vel-rel-node"><span>{base}</span><small>PERP</small></div>
          <div className="vel-rel-connector">
            <span className="vel-rel-link-kicker">{ru?"ЛИНЕЙНАЯ СВЯЗЬ · 24 Ч":"LINEAR ASSOCIATION · 24H"}</span>
            <i data-sign={result.windows.recent24h.correlation<0?"inverse":"same"}
              style={{opacity:.24+.7*Math.abs(result.windows.recent24h.correlation)}}/>
            <strong>r = {result.windows.recent24h.correlation.toFixed(3)}</strong>
          </div>
          <div className="vel-rel-node"><span>{peer}</span><small>PERP</small></div>
        </div>:null}
        <div className="vel-rel-metrics">
          <Coefficient item={result.windows.recent24h} ru={ru}
            label={ru?"Последние 24 часа":"Last 24 hours"}/>
          <Coefficient item={result.windows.previous24h} ru={ru}
            label={ru?"Предыдущие 24 часа":"Previous 24 hours"}/>
          <Coefficient item={result.windows.sevenDays} ru={ru}
            label={ru?"Последние 7 дней":"Last 7 days"}/>
        </div>
        {result.difference24h!==null?<div className="vel-rel-shift">
          <div><strong>{ru?"Изменение корреляции":"Change in observed correlation"}</strong>
            <b>{result.difference24h>=0?"+":""}{result.difference24h.toFixed(3)}</b>
          </div>
          <p>{Math.abs(result.difference24h)>=0.5
            ?(ru?"Крупное изменение выборочной корреляции. Это гипотеза для проверки режима, не доказанный структурный разрыв.":"Large sample-correlation change. Investigate a regime hypothesis; not proof of a structural break.")
            :(ru?"Наблюдаемое различие выборок не является прогнозом.":"Observed sample differences are not a forecast.")}</p>
        </div>:null}
        <div className="vel-rel-shift">
          <strong>{ru?"Опережение / запаздывание · исследование":"Lead / lag · exploratory research"}</strong>
          {result.lagResearch?<div className="vel-rel-metrics">{result.lagResearch.points.map(point=><div className="vel-rel-coefficient" key={point.lagHours}><div className="vel-rel-coefficient-head"><span>{point.lagHours>0?"+":""}{point.lagHours}h</span><strong>{point.correlation!==null?point.correlation.toFixed(3):"—"}</strong></div><small>n={point.samples}</small></div>)}</div>:<p>{ru?"Недостаточно 50 последовательных парных часовых доходностей.":"At least 50 consecutive paired hourly returns are needed."}</p>}
          <p>{ru?"Сдвиг относится ко второму инструменту относительно первого: −1 ч раньше, +1 ч позже. Фиксированные окна, одни и те же 48 базовых доходностей. Это не доказательство опережения и не прогноз.":"Offsets shift the peer relative to the base: −1h earlier, +1h later. Fixed offsets, same 48 base returns. Not evidence of predictive leadership or causality."}</p>
        </div>
        <div className="vel-rel-method">
          <ShieldCheck size={15} aria-hidden="true"/>
          <p>{ru?"Pearson r по логарифмическим доходностям совпадающих последовательных закрытых свечей 1 ч. Размер выборки указан. Отсутствующая история и нулевая вариация не заменяются нулевой корреляцией.":"Pearson r on aligned consecutive closed 1h log returns; sample counts shown. Gaps and zero variance are not replaced with zero correlation."}</p>
        </div>
      </div>:null}
      <small className="vel-rel-disclosure">{ru?"Связь ограничена двумя инструментами одной биржи и выбранными окнами. Возможна случайная корреляция, общий внешний фактор и изменение режима. Не использовать как самостоятельный сигнал LONG/SHORT.":"Two instruments, one venue, limited samples. Spurious association, shared drivers and regime changes remain possible. Not a LONG/SHORT signal."}</small>
    </div>:null}
    {!available||!peer?<p className="vel-rel-empty">
      {ru?"Нужны два свежих наблюдаемых контракта Hyperliquid.":"Two fresh, observed Hyperliquid contracts are required."}
    </p>:null}
  </section>;
}
