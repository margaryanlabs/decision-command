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
  const fmt=(v:number,digits=2)=>v.toLocaleString(ru?"ru-RU":"en-US",{minimumFractionDigits:digits,maximumFractionDigits:digits});
  const values=r?.chart.flatMap(p=>[p.left,p.right])??[];
  const min=values.length?Math.min(...values):0,max=values.length?Math.max(...values):1,span=Math.max(max-min,0.01);
  const line=(key:"left"|"right")=>r?.chart.map((p,i)=>(i===0?"M":"L")+(12+i*336/Math.max(1,r.chart.length-1)).toFixed(2)+" "+(110-(p[key]-min)*94/span).toFixed(2)).join(" ")??"";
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
          <svg viewBox="0 0 360 122" role="img" aria-label={ru?"Нормализованные цены на совпадающих датах":"Normalized prices on matched dates"}>
            {[16,47,79,110].map(y=><line key={y} x1="12" y1={y} x2="348" y2={y} stroke="#39393c" strokeWidth=".5"/>)}
            <path d={line("left")} fill="none" stroke="#f5f5f6" strokeWidth="1.8" vectorEffect="non-scaling-stroke"/>
            <path d={line("right")} fill="none" stroke="#a0a0a4" strokeWidth="1.8" strokeDasharray="5 3" vectorEffect="non-scaling-stroke"/>
          </svg><div><small>{r.from}</small><small>{r.to}</small></div>
        </div>
      </>}
      <p className="vel-daily-sources"><a href={result.left.sourceUrl} target="_blank" rel="noopener noreferrer">{result.left.symbol} · {result.left.source}</a><a href={result.right.sourceUrl} target="_blank" rel="noopener noreferrer">{result.right.symbol} · {result.right.source}</a></p>
    </div>}
    <details><summary>{ru?"Методология":"Methodology"}</summary><p>{ru?"Корреляция Пирсона логарифмических доходностей между одинаковыми датами. Пропуски не заполняются. Время фиксации цен внутри дня может различаться; корреляция не доказывает причинность. Доходность ETF не включает дивиденды.":"Pearson correlation of log returns between matching dates. Missing observations are not filled. Intraday fixing times may differ; correlation does not establish causality. ETF returns exclude dividends."}</p></details>
  </section>;
}
