import {useEffect,useRef,useState} from "react";
import {EYE_COUNTRIES,EYE_MACRO_METRICS,eyeAnnualAvailability,fetchEyeAnnualSeries,type EyeCountry,type EyeMacroIndicator,type EyeAnnualSeries} from "@/domain/eye-world-economy";
export function VetoEyeWorldEconomy({ru}:{ru:boolean}){
  const [left,setLeft]=useState<EyeCountry>("USA"),[right,setRight]=useState<EyeCountry>("CHN");
  const [metric,setMetric]=useState<EyeMacroIndicator>("NY.GDP.MKTP.KD.ZG");
  const [data,setData]=useState<{a:EyeAnnualSeries|null;b:EyeAnnualSeries|null}|null>(null);
  const [status,setStatus]=useState<"idle"|"loading"|"ready"|"partial"|"unavailable">("idle");
  const pending=useRef<AbortController|null>(null);
  useEffect(()=>()=>pending.current?.abort(),[]);
  const reset=()=>{pending.current?.abort();pending.current=null;setData(null);setStatus("idle");};
  const run=async()=>{
    if(left===right)return;
    reset();const c=new AbortController();pending.current=c;setStatus("loading");
    const [a,b]=await Promise.all([fetchEyeAnnualSeries(left,metric,c.signal),fetchEyeAnnualSeries(right,metric,c.signal)]);
    if(c.signal.aborted||pending.current!==c)return;
    pending.current=null;
    setData({a,b});setStatus(eyeAnnualAvailability(a,b).status);
  };
  const compare=data?eyeAnnualAvailability(data.a,data.b).comparison:null;
  const countries=Object.keys(EYE_COUNTRIES) as EyeCountry[];
  const indicators=Object.keys(EYE_MACRO_METRICS) as EyeMacroIndicator[];
  const label=(c:EyeCountry)=>EYE_COUNTRIES[c][ru?0:1];
  const fmt=(n:number)=>n.toLocaleString(ru?"ru-RU":"en-US",{maximumFractionDigits:2});
  const values=compare?.history.flatMap(p=>[p.left,p.right])??[];
  const low=Math.min(0,...values),high=Math.max(0,...values),span=Math.max(high-low,0.01);
  const x=(year:number)=>28+(year-(compare?.history[0]?.year??year))*304/Math.max(1,(compare?.latest.year??year)-(compare?.history[0]?.year??year));
  const y=(value:number)=>100-(value-low)*84/span;
  const path=(k:"left"|"right")=>compare?.history.map((p,i)=>(i===0||p.year!==compare.history[i-1]!.year+1?"M":"L")+x(p.year).toFixed(2)+" "+y(p[k]).toFixed(2)).join(" ")??"";
  return <section id="eye-world-economy" className="vel-eye-daily-relation vel-eye-economy" aria-labelledby="eye-economy-title">
    <header><div><h3 id="eye-economy-title">{ru?"Экономики мира":"World economies"}</h3><p>{ru?"Сопоставьте официальные годовые показатели двух стран.":"Compare official annual indicators of two economies."}</p></div></header>
    <form onSubmit={e=>{e.preventDefault();void run();}}>
      <label>{ru?"Первая страна":"First economy"}<select value={left} onChange={e=>{reset();setLeft(e.target.value as EyeCountry);}}>{countries.map(c=><option value={c} key={c}>{label(c)}</option>)}</select></label>
      <label>{ru?"Вторая страна":"Second economy"}<select value={right} onChange={e=>{reset();setRight(e.target.value as EyeCountry);}}>{countries.map(c=><option value={c} key={c}>{label(c)}</option>)}</select></label>
      <label>{ru?"Показатель":"Indicator"}<select value={metric} onChange={e=>{reset();setMetric(e.target.value as EyeMacroIndicator);}}>{indicators.map(i=><option value={i} key={i}>{EYE_MACRO_METRICS[i][ru?0:1]}</option>)}</select></label>
      <button type="submit" disabled={left===right||status==="loading"}>{status==="loading"?(ru?"Загрузка…":"Loading…"):(ru?"Сравнить":"Compare")}</button>
    </form>
    {left===right&&<p role="status">{ru?"Выберите разные страны.":"Choose different economies."}</p>}
    {status==="unavailable"&&<p role="status">{ru?"Оба источника сейчас недоступны. Повторите запрос.":"Neither series is available. Please retry."}</p>}
    {(status==="partial"||(status==="ready"&&!compare))&&data&&<div aria-live="polite">
      <p role="status">{status==="partial"?(ru?"Доступен только один ряд. Сравнение станет возможным после получения второго.":"Only one series is available. A comparison requires both."):(ru?"Нет общего года. Показаны последние наблюдения отдельно; разница не рассчитывается.":"No common year. Latest observations are shown separately; no spread is calculated.")}</p>
      <div className="vel-world-brief-metrics vel-daily-result">
        {([{country:left,series:data.a},{country:right,series:data.b}]).map(({country,series})=>{
          const point=series?.points.at(-1);
          return <article key={country}><h3>{label(country)}</h3><strong>{point?fmt(point.value)+"%":"—"}</strong><span>{point?String(point.year):(ru?"Нет данных":"Unavailable")}</span>{series&&<a href={series.sourceUrl} target="_blank" rel="noopener noreferrer">World Bank</a>}</article>;
        })}
      </div>
    </div>}
    {compare&&data?.a&&data.b&&<div aria-live="polite">
      <p>{ru?"Последний общий год":"Latest common year"} · {compare.latest.year}</p>
      {(data.a.points.at(-1)?.year!==compare.latest.year||data.b.points.at(-1)?.year!==compare.latest.year)&&<p role="note" data-eye-annual-period-mismatch>{ru?"Более новые наблюдения одной из стран не входят в сравнение.":"Newer observations for either country are excluded from the comparison."} · {label(left)} {data.a.points.at(-1)?.year} / {label(right)} {data.b.points.at(-1)?.year}</p>}
      <div className="vel-world-brief-metrics vel-daily-result">
        <article><h3>{label(left)}</h3><strong>{fmt(compare.latest.left)}%</strong><a href={data.a.sourceUrl} target="_blank" rel="noopener noreferrer">World Bank</a></article>
        <article><h3>{label(right)}</h3><strong>{fmt(compare.latest.right)}%</strong><a href={data.b.sourceUrl} target="_blank" rel="noopener noreferrer">World Bank</a></article>
        <article><h3>{ru?"Разница":"Difference"}</h3><strong>{compare.spread>0?"+":""}{fmt(compare.spread)}</strong><span>{ru?"процентных пункта":"percentage points"}</span></article>
      </div>
      <div className="vel-daily-chart"><div><span>{label(left)} ━</span><span>{label(right)} ┄</span><small>%</small></div>
        <svg viewBox="0 0 360 116" role="img" aria-label={ru?"Годовые показатели по совпадающим годам":"Annual indicators for matching years"}>
          <line x1="28" x2="332" y1={y(0)} y2={y(0)} stroke="#555558" strokeWidth=".7"/>
          <path d={path("left")} fill="none" stroke="#f5f5f6" strokeWidth="1.8" vectorEffect="non-scaling-stroke"/>
          <path d={path("right")} fill="none" stroke="#a0a0a4" strokeWidth="1.8" strokeDasharray="5 3" vectorEffect="non-scaling-stroke"/>
          {compare.history.map(p=><g key={p.year}><circle cx={x(p.year)} cy={y(p.left)} r="2" fill="#f5f5f6"/><circle cx={x(p.year)} cy={y(p.right)} r="2" fill="#a0a0a4"/></g>)}
        </svg><div><small>{compare.history[0]?.year}</small><small>{compare.latest.year}</small></div>
      </div>
      <details><summary>{ru?"Таблица наблюдений":"Observation table"}</summary><div className="vel-eye-economy-table"><table><thead><tr><th>{ru?"Год":"Year"}</th><th>{label(left)}</th><th>{label(right)}</th></tr></thead><tbody>{compare.history.map(p=><tr key={p.year}><td>{p.year}</td><td>{fmt(p.left)}%</td><td>{fmt(p.right)}%</td></tr>)}</tbody></table></div></details>
    </div>}
    <p>{ru?"World Bank WDI · опубликованные годовые данные, возможны пересмотры. Пропущенные годы не заполняются.":"World Bank WDI · published annual observations, subject to revision. Missing years are not filled."}</p>
  </section>;
}
