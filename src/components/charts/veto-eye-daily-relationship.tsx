import {useEffect,useRef,useState} from "react";
import {EYE_DAILY_SYMBOLS,compareEyeDaily,fetchEyeDailySeries,type EyeDailySymbol,type EyeDailyRelation,type EyeDailySeries} from "@/domain/eye-daily-relationship";
type Result={relation:EyeDailyRelation;left:EyeDailySeries;right:EyeDailySeries};
export function VetoEyeDailyRelationship({ru}:{ru:boolean}){
  const [left,setLeft]=useState<EyeDailySymbol>("WTI"),[right,setRight]=useState<EyeDailySymbol>("BRENT");
  const [window,setWindow]=useState<20|40>(20),[result,setResult]=useState<Result|null>(null);
  const [state,setState]=useState<"idle"|"loading"|"unavailable"|"ready">("idle");
  const pending=useRef<AbortController|null>(null);
  useEffect(()=>()=>pending.current?.abort(),[]);
  const reset=()=>{pending.current?.abort();pending.current=null;setResult(null);setState("idle");};
  const run=async()=>{
    if(left===right)return;
    pending.current?.abort();const c=new AbortController();pending.current=c;setState("loading");setResult(null);
    const [a,b]=await Promise.all([fetchEyeDailySeries(left,c.signal),fetchEyeDailySeries(right,c.signal)]);
    if(c.signal.aborted||pending.current!==c)return;
    pending.current=null;
    if(!a||!b){setState("unavailable");return;}
    setResult({left:a,right:b,relation:compareEyeDaily(a,b,window,Date.now())});setState("ready");
  };
  const r=result?.relation;
  const diagnostics=r?.diagnostics;
  const fmt=(v:number,digits=2)=>v.toLocaleString(ru?"ru-RU":"en-US",{minimumFractionDigits:digits,maximumFractionDigits:digits});
  const values=r?.chart.flatMap(p=>[p.left,p.right])??[];
  const min=values.length?Math.min(...values):0,max=values.length?Math.max(...values):1,span=Math.max(max-min,0.01);
  const firstDate=Date.parse(r?.chart[0]?.date??"");
  const lastDate=Date.parse(r?.chart.at(-1)?.date??"");
  const timeX=(date:string)=>12+336*(Date.parse(date)-firstDate)/Math.max(1,lastDate-firstDate);
  const line=(key:"left"|"right")=>r?.chart.map((p,i)=>(i===0?"M":"L")+timeX(p.date).toFixed(2)+" "+(110-(p[key]-min)*94/span).toFixed(2)).join(" ")??"";
  return <section className="vel-eye-daily-relation" id="eye-daily-relationships" aria-labelledby="eye-daily-title">
    <header><div><h3 id="eye-daily-title">{ru?"Межрыночные связи":"Cross-market relationships"}</h3><p>{ru?"Сравнение доходностей на совпадающих датах наблюдений.":"Compare returns over matching observation dates."}</p></div></header>
    <form onSubmit={e=>{e.preventDefault();void run();}}>
      <label>{ru?"Первый инструмент":"First instrument"}<select value={left} onChange={e=>{reset();setLeft(e.target.value as EyeDailySymbol);}}>{EYE_DAILY_SYMBOLS.map(x=><option key={x}>{x}</option>)}</select></label>
      <label>{ru?"Второй инструмент":"Second instrument"}<select value={right} onChange={e=>{reset();setRight(e.target.value as EyeDailySymbol);}}>{EYE_DAILY_SYMBOLS.map(x=><option key={x}>{x}</option>)}</select></label>
      <label>{ru?"Парные интервалы":"Paired intervals"}<select value={window} onChange={e=>{reset();setWindow(e.target.value==="40"?40:20);}}><option value="20">20</option><option value="40">40</option></select></label>
      <button type="submit" disabled={left===right||state==="loading"}>{state==="loading"?(ru?"Расчёт…":"Calculating…"):(ru?"Сравнить":"Compare")}</button>
    </form>
    {left===right&&<p role="status">{ru?"Выберите разные инструменты.":"Choose different instruments."}</p>}
    {state==="unavailable"&&<p role="status">{ru?"Один или оба источника недоступны.":"One or both sources are unavailable."}</p>}
    {r&&result&&<div aria-live="polite">
      {r.status==="INSUFFICIENT"?<p>{ru?"Недостаточно сопоставимой истории для выбранного окна.":"Insufficient comparable history for this window."}</p>:<>
        <div className="vel-world-brief-metrics vel-daily-result">
          <article><h3>{ru?"Корреляция":"Correlation"}</h3><strong>{r.correlation===null?"—":fmt(r.correlation)}</strong><span>{r.status==="ZERO_VARIANCE"?(ru?"Нет вариации":"Zero variance"):r.samples+(ru?" парных интервалов":" paired intervals")}</span></article>
          <article><h3>{left}</h3><strong>{r.leftReturn===null?"—":fmt(r.leftReturn)+"%"}</strong><span>{ru?"Доходность цены":"Price return"}</span></article>
          <article><h3>{right}</h3><strong>{r.rightReturn===null?"—":fmt(r.rightReturn)+"%"}</strong><span>{ru?"Доходность цены":"Price return"}</span></article>
        </div>
        <div className="vel-daily-chart"><div><span>{left} ━</span><span>{right} ┄</span><small>{ru?"Начальное значение = 100":"Start = 100"}</small></div>
          <svg data-eye-date-scale="calendar" viewBox="0 0 360 122" role="img" aria-label={ru?"Нормализованные цены на совпадающих датах":"Normalized prices on matched dates"}>
            {[16,47,79,110].map(y=><line key={y} x1="12" y1={y} x2="348" y2={y} stroke="#39393c" strokeWidth=".5"/>)}
            <path d={line("left")} fill="none" stroke="#f5f5f6" strokeWidth="1.8" vectorEffect="non-scaling-stroke"/>
            <path d={line("right")} fill="none" stroke="#a0a0a4" strokeWidth="1.8" strokeDasharray="5 3" vectorEffect="non-scaling-stroke"/>
          </svg><div><small>{r.from}</small><small>{r.to}</small></div>
        </div>
        {diagnostics?<section className="vel-daily-diagnostics" aria-label={ru?"Устойчивость межрыночной связи":"Relationship stability"}>
          <h4>{ru?"Динамика связи":"Relationship dynamics"}</h4>
          <div className="vel-world-brief-metrics vel-daily-result">
            <article><h3>{ru?"Предыдущее окно":"Previous window"}</h3><strong>{diagnostics.previous?.correlation!=null?fmt(diagnostics.previous.correlation):"—"}</strong><span>{diagnostics.previous?diagnostics.previous.from+" — "+diagnostics.previous.to:(ru?"Недостаточно истории":"Insufficient history")}</span></article>
            <article><h3>{ru?"Изменение r":"Change in r"}</h3><strong>{diagnostics.correlationChange!==null?fmt(diagnostics.correlationChange):"—"}</strong><span>{diagnostics.changeState==="LARGE_SAMPLE_CHANGE"?(ru?"Большое изменение выборки":"Large sample change"):diagnostics.changeState==="OBSERVED_CHANGE"?(ru?"Наблюдаемое различие":"Observed difference"):(ru?"Не измерено":"Not measured")}</span></article>
            <article><h3>{ru?"Волатильность интервалов":"Interval volatility"}</h3><strong>{diagnostics.current.leftVolatilityPct!==null?fmt(diagnostics.current.leftVolatilityPct)+"%":"—"} / {diagnostics.current.rightVolatilityPct!==null?fmt(diagnostics.current.rightVolatilityPct)+"%":"—"}</strong><span>{left} / {right} · {ru?"Без годового пересчёта":"Not annualized"}</span></article>
          </div>
          <div className="vel-daily-chart"><div><span>{ru?"Скользящая корреляция":"Rolling correlation"} · n={r.samples}</span><small>{ru?"Точки по концам окон":"Window endpoints"}</small></div>
            <svg viewBox="0 0 360 112" role="img" aria-label={ru?"Скользящая корреляция доходностей":"Rolling return correlation"}>
              {[14,54,94].map(y=><line key={y} x1="12" y1={y} x2="348" y2={y} stroke="#39393c" strokeWidth=".6"/>)}
              {diagnostics.rolling.map(point=>point.correlation!==null?<circle key={point.to} cx={12+336*(Date.parse(point.to)-Date.parse(diagnostics.rolling[0]!.to))/Math.max(1,Date.parse(diagnostics.rolling.at(-1)!.to)-Date.parse(diagnostics.rolling[0]!.to))} cy={54-40*point.correlation} r="2" fill="#f5f5f6"><title>{point.to+" · r="+fmt(point.correlation)}</title></circle>:null)}
              <text x="14" y="12" fill="#b5b5b8" fontSize="9">+1</text><text x="14" y="52" fill="#b5b5b8" fontSize="9">0</text><text x="14" y="92" fill="#b5b5b8" fontSize="9">−1</text>
            </svg><div><small>{diagnostics.rolling[0]?.to??"—"}</small><small>{diagnostics.rolling.at(-1)?.to??"—"}</small></div>
          </div>
          <p>{diagnostics.divergence==="OPPOSITE_PERIOD_RETURNS"?(ru?"Доходности за период имеют противоположные знаки.":"Period returns have opposite signs."):(ru?"Противоположные знаки доходностей не наблюдаются.":"No opposite-sign period returns.")} {ru?"Это описание, не прогноз и не доказанный структурный разрыв.":"Descriptive only; not a forecast or established structural break."}</p>
          <p>{ru?"Многодневных интервалов: ":"Multi-day intervals: "}{diagnostics.current.multiDayIntervals}/{r.samples}. {ru?"Опережение/запаздывание не измеряется: время фиксации цен внутри дня различается.":"Lead/lag not measured: intraday fixing times may differ."}</p>
        </section>:null}
      </>}
      <p className="vel-daily-sources"><a href={result.left.sourceUrl} target="_blank" rel="noopener noreferrer">{result.left.symbol} · {result.left.source}</a><a href={result.right.sourceUrl} target="_blank" rel="noopener noreferrer">{result.right.symbol} · {result.right.source}</a></p>
    </div>}
    <details><summary>{ru?"Методология":"Methodology"}</summary><p>{ru?"Корреляция Пирсона логарифмических доходностей между одинаковыми датами. Пропуски не заполняются. Время фиксации цен внутри дня может различаться; корреляция не доказывает причинность. Доходность ETF не включает дивиденды.":"Pearson correlation of log returns between matching dates. Missing observations are not filled. Intraday fixing times may differ; correlation does not establish causality. ETF returns exclude dividends."}</p></details>
  </section>;
}
