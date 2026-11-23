import {createFileRoute,Link} from "@tanstack/react-router";
import {useEffect,useMemo,useState} from "react";
import {useI18n} from "@/lib/i18n";
import {
  WORLD_MACRO_INDICATORS,compareWorldMacroSeries,
  type WorldMacroCountry,type WorldMacroIndicator,type WorldMacroSeries,
} from "@/domain/veto-world-macro";
import "@/components/markets/veto-world-macro.css";

type CountriesReply={ok:true;view:"countries";countries:WorldMacroCountry[]}|{ok:false;code:string};
type SeriesReply={ok:true;view:"series";series:WorldMacroSeries}|{ok:false;code:string};
const indicators=Object.keys(WORLD_MACRO_INDICATORS) as WorldMacroIndicator[];
export const Route=createFileRoute("/_shell/world-macro")({
  head:()=>({meta:[{title:"VETO Global — World Macro Research"}]}),
  component:WorldMacroPage,
});
async function getJson<T>(url:string,signal:AbortSignal):Promise<T>{
  const reply=await fetch(url,{signal,headers:{Accept:"application/json"}});
  const result:unknown=await reply.json();
  if(!result||typeof result!=="object"||!("ok" in result))throw Error("INVALID_SOURCE_REPLY");
  return result as T;
}
function num(value:number):string {
  return new Intl.NumberFormat("en-US",{minimumFractionDigits:0,maximumFractionDigits:2}).format(value);
}
function chartLines(a:WorldMacroSeries,b:WorldMacroSeries) {
  const all=[...a.observations,...b.observations];
  const minYear=Math.min(...all.map(p=>p.year)),maxYear=Math.max(...all.map(p=>p.year));
  const minValue=Math.min(...all.map(p=>p.value)),maxValue=Math.max(...all.map(p=>p.value));
  const dx=Math.max(1,maxYear-minYear),dy=Math.max(0.001,maxValue-minValue);
  const path=(series:WorldMacroSeries)=>series.observations.map((p,i)=>
    (i===0||p.year-series.observations[i-1]!.year>1?"M":"L")+
    (44+((p.year-minYear)/dx)*650).toFixed(2)+" "+
    (205-((p.value-minValue)/dy)*155).toFixed(2)).join(" ");
  return {first:path(a),second:path(b),minYear,maxYear,minValue,maxValue};
}
function WorldMacroPage(){
  const {locale}=useI18n(),ru=locale==="ru";
  const t=(en:string,translated:string)=>ru?translated:en;
  const [countries,setCountries]=useState<WorldMacroCountry[]>([]);
  const [countryError,setCountryError]=useState(false);
  const [first,setFirst]=useState("USA"),[second,setSecond]=useState("CHN");
  const [indicator,setIndicator]=useState<WorldMacroIndicator>("NY.GDP.MKTP.KD.ZG");
  const [left,setLeft]=useState<SeriesReply|null>(null);
  const [right,setRight]=useState<SeriesReply|null>(null);
  const [loading,setLoading]=useState(true);
  const [filter,setFilter]=useState("");
  useEffect(()=>{
    const controller=new AbortController();
    void getJson<CountriesReply>("/api/charts-world-macro?view=countries",controller.signal)
      .then(data=>{
        if(controller.signal.aborted)return;
        if(!data.ok){setCountryError(true);return;}
        setCountries(data.countries);setCountryError(false);
      }).catch(()=>{if(!controller.signal.aborted)setCountryError(true);});
    return()=>controller.abort();
  },[]);
  useEffect(()=>{
    if(!countries.length)return;
    const controller=new AbortController();
    setLeft(null);setRight(null);setLoading(true);
    const request=(country:string)=>getJson<SeriesReply>(
      "/api/charts-world-macro?"+new URLSearchParams({view:"series",country,indicator}),
      controller.signal
    );
    void Promise.allSettled([request(first),request(second)]).then(results=>{
      if(controller.signal.aborted)return;
      setLeft(results[0]?.status==="fulfilled"?results[0].value:{ok:false,code:"WDI_SOURCE_UNAVAILABLE"});
      setRight(results[1]?.status==="fulfilled"?results[1].value:{ok:false,code:"WDI_SOURCE_UNAVAILABLE"});
      setLoading(false);
    });
    return()=>controller.abort();
  },[first,second,indicator,countries]);
  const a=left?.ok&&left.view==="series"?left.series:null;
  const b=right?.ok&&right.view==="series"?right.series:null;
  const sameYear=a&&b?compareWorldMacroSeries(a,b):null;
  const lines=useMemo(()=>a&&b?chartLines(a,b):null,[a,b]);
  const shown=useMemo(()=>countries.filter(c=>
    (c.name+" "+c.id+" "+c.region).toLowerCase().includes(filter.toLowerCase())).slice(0,120)
  ,[countries,filter]);
  return <main className="veto-world-macro">
    <div className="veto-world-macro__top">
      <div>
        <small>VETO / GLOBAL MARKETS / WORLD MACRO</small>
        <h1>{t("Country fundamentals, compared.","Макроэкономика стран в сравнении.")}</h1>
        <p>{t("Official historical economic evidence across the world. Built for cross-asset research, not executable prices or intraday signals.",
          "Официальная история мировой экономики для межрыночных исследований. Это не торговые цены и не внутридневные сигналы.")}</p>
      </div>
      <div className="veto-world-macro__links">
        <Link to="/treasury-rates" className="veto-world-macro__back">{t("U.S. Treasury yields","Доходности Treasury")}</Link>
        <Link to="/markets" className="veto-world-macro__back">{t("Back to markets","К рынкам")}</Link>
      </div>
    </div>
    <section className="veto-world-macro__panel">
      <header><strong>{t("World Bank / World Development Indicators","Всемирный банк / WDI")}</strong>
        <span>{countries.length?countries.length+" "+t("economies","экономик"):t("Loading official directory…","Получаем справочник стран…")}</span></header>
      <div className="veto-world-macro__controls">
        <label>{t("Metric","Показатель")}
          <select value={indicator} onChange={e=>setIndicator(e.target.value as WorldMacroIndicator)}>
            {indicators.map(id=><option key={id} value={id}>
              {WORLD_MACRO_INDICATORS[id][ru?"ru":"en"]}
            </option>)}
          </select>
        </label>
        <label>{t("Find country","Найти страну")}
          <input type="search" value={filter} onChange={e=>setFilter(e.target.value)}
            placeholder={t("Search name, ISO, region…","Название, код ISO, регион…")}/>
        </label>
        <label>{t("Economy A","Страна A")}
          <select value={first} onChange={e=>setFirst(e.target.value)} disabled={!countries.length}>
            {countries.find(c=>c.id===first)&&<option value={first}>
              {countries.find(c=>c.id===first)!.name}</option>}
            {shown.filter(c=>c.id!==first).map(c=><option key={c.id} value={c.id}>{c.name} · {c.id}</option>)}
          </select>
        </label>
        <label>{t("Economy B","Страна B")}
          <select value={second} onChange={e=>setSecond(e.target.value)} disabled={!countries.length}>
            {countries.find(c=>c.id===second)&&<option value={second}>
              {countries.find(c=>c.id===second)!.name}</option>}
            {shown.filter(c=>c.id!==second).map(c=><option key={c.id} value={c.id}>{c.name} · {c.id}</option>)}
          </select>
        </label>
      </div>
      {countryError&&<p className="veto-world-macro__warning" role="alert">
        {t("Country directory unavailable. No estimates are substituted.","Справочник стран недоступен. Подмена оценками не выполняется.")}
      </p>}
      <div aria-live="polite" className="veto-world-macro__results">
        {loading||(!left&&!right)?<p>{t("Loading dated official observations…","Загружаем официальные наблюдения по годам…")}</p>:
        <div className="veto-world-macro__metrics">
          {[{value:a,id:first},{value:b,id:second}].map(({value,id})=>
            <article key={id}>
              <small>{value?.countryName??countries.find(c=>c.id===id)?.name??id}</small>
              <strong>{value?num(value.latest.value)+"%":"—"}</strong>
              <span>{value?t("Most recent","Последнее наблюдение")+" · "+value.latest.year:
                t("No published observation","Нет опубликованного наблюдения")}</span>
            </article>)}
        </div>}
        {a&&b&&lines&&<div className="veto-world-macro__plot">
          <div className="veto-world-macro__legend">
            <span><i className="veto-world-macro__line-a"/>{a.countryName}</span>
            <span><i className="veto-world-macro__line-b"/>{b.countryName}</span>
          </div>
          <svg role="img" aria-label={t("Two annual observation series, independently sourced","Два официальных годовых временных ряда")}
            viewBox="0 0 740 250" preserveAspectRatio="xMidYMid meet">
            <path d="M44 50 H694 M44 127 H694 M44 205 H694" fill="none" stroke="currentColor" strokeOpacity=".15"/>
            <path d={lines.first} fill="none" stroke="#f5f5f6" strokeWidth="2.5" strokeLinejoin="round"/>
            <path d={lines.second} fill="none" stroke="#a36b7b" strokeWidth="2.5" strokeLinejoin="round"/>
            <text x="44" y="235" fill="currentColor" fontSize="11">{lines.minYear}</text>
            <text x="650" y="235" fill="currentColor" fontSize="11">{lines.maxYear}</text>
            <text x="48" y="42" fill="currentColor" fontSize="10">{num(lines.maxValue)}%</text>
            <text x="48" y="220" fill="currentColor" fontSize="10">{num(lines.minValue)}%</text>
          </svg>
        </div>}
        <p className="veto-world-macro__shared">{sameYear?
          t("Same-year comparison","Сравнение за один год")+": "+sameYear.year+
          " · "+num(sameYear.left)+"% / "+num(sameYear.right)+"% · Δ "+num(sameYear.difference)+" "+t("pp","п.п."):
          t("No common published year for comparison. Latest values may refer to different years.",
            "Нет общего опубликованного года. Последние значения могут относиться к разным периодам.")}</p>
      </div>
      <footer>
        <p>{t("Source: The World Bank, World Development Indicators (WDI), CC BY 4.0. Original annual data; no interpolation. Values can be revised and differ in publication dates. Calculated comparison: VETO.",
          "Источник: Всемирный банк, World Development Indicators (WDI), CC BY 4.0. Годовые данные без интерполяции. Возможны пересмотры и разные даты публикации. Сравнение рассчитано VETO.")}</p>
        <a href={"https://data.worldbank.org/indicator/"+indicator} target="_blank" rel="noreferrer noopener">
          {t("Open primary source","Перейти к первоисточнику")}
        </a>
        <a href="https://datacatalog.worldbank.org/infrastructure-data/search/dataset/0037712/world-development-indicators"
          target="_blank" rel="noreferrer noopener">{t("Dataset & license","Набор данных и лицензия")}</a>
      </footer>
    </section>
  </main>;
}
