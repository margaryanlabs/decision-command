import {createFileRoute,Link} from "@tanstack/react-router";
import {useEffect,useMemo,useState} from "react";
import {useI18n} from "@/lib/i18n";
import {
  TREASURY_TENORS,type TreasuryRatesResult,type TreasuryTenor,type TreasuryYieldRow,
} from "@/domain/veto-us-treasury-rates";
import "@/components/markets/veto-us-treasury-rates.css";

type Reply={ok:true;rates:TreasuryRatesResult}|{ok:false;code:string};
export const Route=createFileRoute("/_shell/treasury-rates")({
  head:()=>({meta:[{title:"VETO Global — Treasury Rates Desk"}]}),
  component:RatesDesk,
});
const num=(value:number|undefined,ru:boolean,decimals=2)=>
  value===undefined?"—":new Intl.NumberFormat(ru?"ru-RU":"en-US",{
    minimumFractionDigits:decimals,maximumFractionDigits:decimals,
  }).format(value);
function historyPath(rows:TreasuryYieldRow[],tenor:TreasuryTenor):string {
  const points=rows.flatMap(row=>row.yields[tenor]===undefined?[]:[{
    x:row.timeMs,y:row.yields[tenor]!,
  }]);
  if(points.length<2)return "";
  const minX=points[0]!.x,maxX=points.at(-1)!.x,
    low=Math.min(...points.map(p=>p.y)),high=Math.max(...points.map(p=>p.y));
  const width=Math.max(maxX-minX,1),height=Math.max(high-low,0.001);
  return points.map((p,i)=>
    (i===0?"M":"L")+(40+(p.x-minX)/width*630).toFixed(1)+" "+
    (190-(p.y-low)/height*150).toFixed(1)).join(" ");
}
function curvePath(row:TreasuryYieldRow):string {
  const points=TREASURY_TENORS.map((item,i)=>({x:36+i*61,y:row.yields[item.label]}));
  const valid=points.filter(p=>p.y!==undefined);
  if(valid.length<2)return "";
  const low=Math.min(...valid.map(p=>p.y!)),high=Math.max(...valid.map(p=>p.y!)),
    scale=Math.max(high-low,.001);
  let prior=-2;
  return points.flatMap((p,i)=>{
    if(p.y===undefined)return [];
    const prefix=i===prior+1?"L":"M";
    prior=i;
    return [prefix+p.x+" "+(188-(p.y-low)/scale*144).toFixed(1)];
  }).join(" ");
}
function RatesDesk(){
  const {locale}=useI18n(),ru=locale==="ru";
  const t=(en:string,translated:string)=>ru?translated:en;
  const currentYear=new Date().getUTCFullYear();
  const [year,setYear]=useState(currentYear);
  const [tenor,setTenor]=useState<TreasuryTenor>("10Y");
  const [reply,setReply]=useState<Reply|null>(null);
  const [loading,setLoading]=useState(true);
  useEffect(()=>{
    const controller=new AbortController();
    setReply(null);setLoading(true);
    void fetch("/api/charts-us-treasury-rates?"+new URLSearchParams({year:String(year)}),{
      signal:controller.signal,headers:{Accept:"application/json"},
    }).then(async response=>{
      const payload:unknown=await response.json();
      if(!payload||typeof payload!=="object"||!("ok" in payload))
        throw Error("INVALID_TREASURY_REPLY");
      return payload as Reply;
    }).then(result=>{
      if(!controller.signal.aborted){setReply(result);setLoading(false);}
    }).catch(()=>{
      if(!controller.signal.aborted){setReply({ok:false,code:"TREASURY_SOURCE_UNAVAILABLE"});setLoading(false);}
    });
    return()=>controller.abort();
  },[year]);
  const data=reply?.ok?reply.rates:null;
  const history=useMemo(()=>data?historyPath(data.series,tenor):"",[data,tenor]);
  const curve=useMemo(()=>data?curvePath(data.latest):"",[data]);
  const latest=data?.latest;
  return <main className="veto-us-rates">
    <header className="veto-us-rates__head">
      <div>
        <small>VETO / GLOBAL MARKETS / RATES</small>
        <h1>{t("U.S. Treasury Yield Curve","Кривая доходности казначейских облигаций США")}</h1>
        <p>{t(
          "Verified official daily rates, historical maturities and observed curve slopes. Rates evidence for global equities, FX, commodities and risk decisions.",
          "Официальные дневные ставки, история по срокам и наблюдаемые наклоны кривой. Контекст для мировых акций, валют, сырья и рисков."
        )}</p>
      </div>
      <Link to="/world-macro">{t("World macro","Макро по странам")}</Link>
    </header>
    <section className="veto-us-rates__panel">
      <div className="veto-us-rates__toolbar">
        <div><strong>{t("Treasury par yield curve","Кривая парных доходностей Treasury")}</strong>
          <small>{t("Daily official observation · % per annum, no intraday quotes",
            "Официальное дневное наблюдение · % годовых, не внутридневные котировки")}</small></div>
        <label>{t("Calendar year","Календарный год")}
          <select value={year} onChange={e=>setYear(Number(e.target.value))}>
            {[currentYear,currentYear-1,currentYear-2].filter(y=>y>=1990).map(y=>
              <option value={y} key={y}>{y}</option>)}
          </select>
        </label>
      </div>
      {loading?<div className="veto-us-rates__empty" role="status">
        {t("Loading official Treasury observations…","Загружаем официальные наблюдения Treasury…")}
      </div>:!data?<div className="veto-us-rates__empty" role="status">
        <strong>{t("Official source unavailable","Официальный источник недоступен")}</strong>
        <span>{t("No substitute curve or guessed values are displayed.",
          "Предположительные доходности и подменные графики не показываются.")}</span>
        <small>{reply&&!reply.ok?reply.code:"TREASURY_SOURCE_UNAVAILABLE"}</small>
      </div>:<>
        <div className="veto-us-rates__stats">
          {([
            {key:"2Y" as TreasuryTenor,label:"2Y"},
            {key:"10Y" as TreasuryTenor,label:"10Y"},
            {key:"30Y" as TreasuryTenor,label:"30Y"},
          ]).map(({key,label})=><article key={key}>
            <small>{label}</small>
            <strong>{num(latest?.yields[key],ru)}%</strong>
            <span>{latest?.date}</span>
          </article>)}
          <article><small>2Y–10Y</small>
            <strong>{data.spread2s10sBps===null?"—":num(data.spread2s10sBps,ru,1)+" bp"}</strong>
            <span>{t("Observed curve spread","Наблюдаемый спред кривой")}</span>
          </article>
        </div>
        <div className="veto-us-rates__charts">
          <section className="veto-us-rates__chart">
            <h2>{t("Latest complete curve","Последняя наблюдаемая кривая")}</h2>
            <svg viewBox="0 0 700 230" role="img" aria-label={t(
              "Latest observed U.S. Treasury par yields by maturity","Последние официальные доходности Treasury по срокам")}>
              <path d="M36 40 H646 M36 113 H646 M36 188 H646" fill="none" stroke="currentColor" strokeOpacity=".17"/>
              <path d={curve} fill="none" stroke="#d9d5da" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round"/>
              {TREASURY_TENORS.map((item,i)=><text key={item.label}
                x={36+i*61} y="216" textAnchor="middle" fontSize="10" fill="currentColor">{item.label}</text>)}
            </svg>
          </section>
          <section className="veto-us-rates__chart">
            <div className="veto-us-rates__chart-top">
              <h2>{t("Historical tenor","История доходности")}</h2>
              <select aria-label={t("Treasury maturity","Срок доходности")} value={tenor}
                onChange={e=>setTenor(e.target.value as TreasuryTenor)}>
                {TREASURY_TENORS.map(item=><option key={item.label} value={item.label}>{item.label}</option>)}
              </select>
            </div>
            <svg viewBox="0 0 700 230" role="img" aria-label={t(
              "Selected maturity observed historical daily rates","История официальных дневных ставок выбранного срока")}>
              <path d="M40 40 H670 M40 115 H670 M40 190 H670" stroke="currentColor" strokeOpacity=".17" fill="none"/>
              <path d={history} stroke="#d9d5da" strokeWidth="2.5" fill="none"
                strokeLinejoin="round" strokeLinecap="round"/>
              <text x="40" y="216" fontSize="10" fill="currentColor">{data.series[0]?.date}</text>
              <text x="586" y="216" fontSize="10" fill="currentColor">{latest?.date}</text>
            </svg>
          </section>
        </div>
        <div className="veto-us-rates__footer-stats">
          <span>{t("Last observed date","Последняя дата")}: <strong>{latest?.date}</strong></span>
          <span>{t("Observed trading days","Дней с наблюдениями")}: <strong>{data.series.length}</strong></span>
          <span>3M–10Y: <strong>{data.spread3m10yBps===null?"—":num(data.spread3m10yBps,ru,1)+" bp"}</strong></span>
        </div>
      </>}
      <footer>
        <p>{t(
          "Source: U.S. Department of the Treasury, daily par yield curve (constant maturity). Data are official daily reference yields, not executable prices, Treasury bond futures, market forecasts or live trading signals.",
          "Источник: Минфин США, ежедневная кривая парных доходностей постоянного срока. Это официальные дневные ориентиры, не цены исполнения, фьючерсы, прогнозы или сигналы реальной торговли."
        )}</p>
        <a href="https://home.treasury.gov/resource-center/data-chart-center/interest-rates/TextView?type=daily_treasury_yield_curve"
          target="_blank" rel="noreferrer noopener">{t("Open official Treasury data","Открыть данные Минфина США")}</a>
      </footer>
    </section>
  </main>;
}
