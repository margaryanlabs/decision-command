import {useEffect,useState} from "react";
import {Activity,ArrowUpRight,BarChart3,CalendarClock,Clock3,GitCompareArrows,Info,ShieldCheck} from "lucide-react";
import {verifyEyeHistoricalAnalogs,type EyeHistoricalAnalogReport,type EyeHistoricalMatch} from "@/domain/eye-historical-analogs";
import "./veto-eye-historical-analogs.css";

type Load="idle"|"loading"|"ready"|"error";
const fmt=(n:number)=>(n>=0?"+":"")+n.toFixed(2)+"%";
const utc=(n:number,ru:boolean)=>new Date(n).toLocaleString(ru?"ru-RU":"en-GB",{
  timeZone:"UTC",day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"
})+" UTC";
function HistoricalPath({sample}:{sample:EyeHistoricalMatch}){
  const data=sample.observedPath24hPct;
  const low=Math.min(...data,-.3),high=Math.max(...data,.3),scale=Math.max(high-low,.5);
  const points=data.map((value,i)=>{
    const x=10+240*i/24;
    const y=67-56*(value-low)/scale;
    return x.toFixed(2)+","+y.toFixed(2);
  }).join(" ");
  const zeroY=67-56*(0-low)/scale;
  return <svg viewBox="0 0 260 81" role="img" className="vel-historical-chart"
    aria-label="Historical close-to-close return path, 0 to 24 hours"
    preserveAspectRatio="none">
    <line x1="10" y1={zeroY} x2="250" y2={zeroY} stroke="#5a4b50"
      strokeWidth="1" strokeDasharray="3 4"/>
    <polyline fill="none" stroke="#bd8c9d" strokeWidth="2.1"
      vectorEffect="non-scaling-stroke" points={points} strokeLinejoin="round" strokeLinecap="round"/>
    <circle cx="250" cy={Number(points.split(" ").at(-1)?.split(",")[1]??"0")}
      r="3.5" fill="#ead0d9"/>
    <text x="10" y="79" fill="#aba0a4" fontSize="8">0H</text>
    <text x="241" y="79" fill="#aba0a4" fontSize="8">24H</text>
  </svg>;
}
function MatchCard({match,ru,index}:{match:EyeHistoricalMatch;ru:boolean;index:number}){
  return <article className="vel-historical-card">
    <div className="vel-historical-card-top">
      <span>{ru?"АНАЛОГ":"ANALOG"} {String(index+1).padStart(2,"0")}</span>
      <time dateTime={new Date(match.anchorCloseAt).toISOString()}>{utc(match.anchorCloseAt,ru)}</time>
    </div>
    <HistoricalPath sample={match}/>
    <div className="vel-historical-card-stats">
      <div><small>{ru?"Следующие 4H":"Next 4H"}</small>
        <strong data-direction={match.outcome4hPct>=0?"up":"down"}>{fmt(match.outcome4hPct)}</strong></div>
      <div><small>{ru?"Следующие 24H":"Next 24H"}</small>
        <strong data-direction={match.outcome24hPct>=0?"up":"down"}>{fmt(match.outcome24hPct)}</strong></div>
    </div>
    <div className="vel-historical-card-bottom">
      <span>{ru?"Дистанция признаков":"Feature distance"}</span>
      <b>{match.distance.toFixed(3)}</b>
    </div>
  </article>;
}
export function VetoEyeHistoricalAnalogs({
  ru,symbol,available,exploreRevision=0
}:{ru:boolean;symbol:string;available:boolean;exploreRevision?:number}){
  const [expanded,setExpanded]=useState(false);
  const [revision,setRevision]=useState(0);
  const [load,setLoad]=useState<Load>("idle");
  const [report,setReport]=useState<EyeHistoricalAnalogReport|null>(null);
  useEffect(()=>{if(exploreRevision>0)setExpanded(true);},[exploreRevision]);
  useEffect(()=>{
    if(!expanded||!available){
      setLoad("idle");setReport(null);
      return;
    }
    let active=true;
    const controller=new AbortController();
    setLoad("loading");setReport(null);
    void (async()=>{
      try{
        const res=await fetch("/api/eye-historical-analogs?symbol="+encodeURIComponent(symbol),{
          cache:"no-store",signal:AbortSignal.any([
            controller.signal,AbortSignal.timeout(12000)
          ])
        });
        if(!res.ok)throw Error("HISTORICAL_DATA_UNAVAILABLE");
        const raw:unknown=await res.json();
        const valid=verifyEyeHistoricalAnalogs(raw,symbol,Date.now());
        if(active&&!controller.signal.aborted){
          setReport(valid);setLoad(valid?"ready":"error");
        }
      }catch{
        if(active&&!controller.signal.aborted)setLoad("error");
      }
    })();
    return()=>{active=false;controller.abort();};
  },[expanded,available,symbol,revision]);
  // Guard the first paint after switching instruments, before effect cleanup.
  const confirmed=report?.symbol===symbol?report:null;
  const observed=confirmed?.status==="OBSERVED"?confirmed:null;
  const current=confirmed?.current;
  return <section id="eye-historical-analogs" className="vel-historical-root"
    aria-label={ru?"Исторические рыночные аналоги":"Historical market-pattern analogues"}>
    <header className="vel-historical-header">
      <div>
        <span className="vel-historical-kicker">
          <GitCompareArrows size={15} aria-hidden="true"/> VETO / HISTORICAL PARALLELS
        </span>
        <h3>{ru?"Когда рынок выглядел похоже?":"When did the market look similar?"}</h3>
        <p>{ru?"Исторические режимы той же биржи. Проверяем признаки прошлого, затем смотрим фактические исходы — без прогнозирования следующей сделки.":"Compare historical patterns on the same venue. Match past-only features first, then inspect what actually happened next — not a trade forecast."}</p>
      </div>
      <button type="button" onClick={()=>setExpanded(v=>!v)}
        disabled={!available} aria-expanded={expanded} className="vel-historical-toggle">
        {expanded?(ru?"Свернуть":"Collapse"):(ru?"Найти аналоги":"Find historical parallels")}
        <ArrowUpRight size={15} aria-hidden="true"/>
      </button>
    </header>
    {expanded?<div className="vel-historical-body">
      <div className="vel-historical-meta">
        <div><span><BarChart3 size={14} aria-hidden="true"/>
          {ru?"Контракт":"Contract"}</span><strong>{symbol} / HYPERLIQUID PERP</strong></div>
        <span><Clock3 size={13} aria-hidden="true"/>
          {ru?"Только закрытые свечи 1H":"Completed 1H bars only"}</span>
      </div>
      {load==="loading"?<p className="vel-historical-pending" role="status">
        <Activity size={14} aria-hidden="true"/>
        {ru?"Проверяем исторические свечи и вычисляем сходство…":"Verifying historical candles and ranking matched regimes…"}
      </p>:null}
      {load==="error"?<div className="vel-historical-error" role="status">
        <p>{ru?"Исторические данные не подтверждены. Результаты не подставляются.":"Historical data could not be verified. No synthetic results are shown."}</p>
        <button type="button" onClick={()=>setRevision(x=>x+1)}>
          {ru?"Повторить":"Retry"}
        </button>
      </div>:null}
      {load==="ready"&&confirmed?<div className="vel-historical-results">
        <div className="vel-historical-headline">
          <div><strong>{ru?"Текущий наблюдаемый режим":"Current observed regime"}</strong>
            <span>{confirmed.anchorCloseAt?utc(confirmed.anchorCloseAt,ru):"—"}</span></div>
          <span>{ru?"История":"History"} · {confirmed.sampleSpanDays.toFixed(1)} {ru?"дней":"days"} · {confirmed.sourceBars} {ru?"свечей":"bars"}</span>
        </div>
        <div className="vel-historical-features">
          {([
            ["4H",current?.change4hPct??null],
            ["24H",current?.change24hPct??null],
            [ru?"Волатильность 24H":"24H volatility",current?.realizedVol24hPct??null]
          ] as const).map(([label,value])=>
            <div key={label}><span>{label}</span>
              <strong>{value!==null?fmt(value):"—"}</strong></div>)}
        </div>
        {observed?<div className="vel-historical-observed">
          <div className="vel-historical-summary-head">
            <strong><CalendarClock size={15} aria-hidden="true"/>
              {ru?"Что произошло после похожих периодов":"What followed past matching periods"}</strong>
            <small>{observed.outcomes.count} {ru?"независимо отобранных периодов":"separated historical samples"}</small>
          </div>
          <div className="vel-historical-summary-stats">
            <div><span>{ru?"Медиана после 4H":"Median after 4H"}</span>
              <strong>{observed.outcomes.median4hPct!==null?fmt(observed.outcomes.median4hPct):"—"}</strong></div>
            <div><span>{ru?"Медиана после 24H":"Median after 24H"}</span>
              <strong>{observed.outcomes.median24hPct!==null?fmt(observed.outcomes.median24hPct):"—"}</strong></div>
            <div><span>{ru?"Диапазон исходов 24H":"24H outcome range"}</span>
              <strong>{observed.outcomes.min24hPct!==null&&observed.outcomes.max24hPct!==null?
                fmt(observed.outcomes.min24hPct)+" → "+fmt(observed.outcomes.max24hPct):"—"}</strong></div>
          </div>
          <div className="vel-historical-cards">
            {observed.matches.map((item,i)=><MatchCard
              key={item.anchorCloseAt} match={item} ru={ru} index={i}/>)}
          </div>
          <p className="vel-historical-outcome-note">
            {ru?"Положительных 24H исходов: ":"Positive 24H outcomes: "}
            <strong>{observed.outcomes.positive24hCount} / {observed.outcomes.count}</strong>.
            {" "}{ru?"Это описание маленькой выбранной выборки, а не вероятность роста или ожидаемая доходность.":"Descriptive count from a small selected sample, NOT an upside probability or expected return."}
          </p>
        </div>:<div className="vel-historical-insufficient">
          <Info size={15} aria-hidden="true"/>
          <p>{ru?"Слишком мало независимых исторических эпизодов для корректного сравнения. Система не выдумывает аналоги и результаты.":"Insufficient separated historical episodes for a defensible comparison. No fabricated analogues or outcomes."}</p>
        </div>}
      </div>:null}
      <div className="vel-historical-method">
        <ShieldCheck size={15} aria-hidden="true"/>
        <p>{ru?"Метод: совпадение закрытых свечей по доходности 4H, 24H и реализованной волатильности 24H. Отбор выполняется без просмотра будущих исходов; затем показываются результаты следующих 4/24 часов. Эпизоды разнесены минимум на 48 часов. Это не сравнение исторических новостей и не торговый сигнал.":"Method: past-only 4H and 24H returns and 24H realized volatility on closed bars. Similarity is ranked before subsequent 4H/24H outcomes are inspected. Selected episodes are at least 48 hours apart. This is not a historical news-event match or trading signal."}</p>
      </div>
    </div>:null}
    <footer className="vel-historical-footer">
      <ShieldCheck size={14} aria-hidden="true"/>
      {ru?"Исторические исходы не являются прогнозом. Выборка ограничена доступной историей конкретного контракта и одной площадкой; совпадение режима не доказывает будущего результата.":"Historical outcomes are not forecasts. Samples are limited to the chosen contract and venue; a similar past regime does not establish a future outcome."}
    </footer>
  </section>;
}
