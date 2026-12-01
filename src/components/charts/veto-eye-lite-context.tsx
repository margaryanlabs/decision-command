import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Activity, ArrowUpRight, BookOpenCheck, ChevronDown, CircleAlert, Clock3, ExternalLink, Globe2, Link2, Newspaper, RadioTower, RefreshCw, Search, ShieldCheck, Sparkles } from "lucide-react";
import { eyeSentimentLabel, eyeTopicLabel, eyeHeadlinePriority, EYE_SOURCE_REGISTRY, readEyeSourceReceipts, type EyeLiveContext, type EyeTopic, type EyeHeadline } from "@/domain/eye-lite-context";

type LoadState="loading"|"ready"|"stale"|"error";
const MAX_CONTEXT_AGE_MS=15*60_000;
const CONTEXT_REQUEST_TIMEOUT_MS=12_000;
const empty:EyeLiveContext={asOf:0,news:[],social:[],sentiment:null,
  sources:{news:"UNAVAILABLE",social:"UNAVAILABLE",sentiment:"UNAVAILABLE",x:"NOT_CONNECTED"}};
function cleanData(raw:unknown):EyeLiveContext{
  if(!raw||typeof raw!=="object")throw Error("INVALID_CONTEXT");
  const obj=raw as EyeLiveContext;
  if(!Array.isArray(obj.news)||!Array.isArray(obj.social)||!obj.sources||typeof obj.sources!=="object"||
     !Number.isSafeInteger(obj.asOf)||obj.asOf<=0||obj.asOf>Date.now()+300_000)throw Error("INVALID_CONTEXT");
  return obj;
}
export function useVetoEyeLiveContext(){
  const [data,setData]=useState<EyeLiveContext>(empty);
  const [state,setState]=useState<LoadState>("loading");
  const [nonce,refresh]=useState(0);
  // Retain ONLY a response validated by cleanData, never a fabricated fallback.
  // An old snapshot stays inspectable, but is never promoted to LIVE/READY.
  const lastVerified=useRef<EyeLiveContext|null>(null);
  useEffect(()=>{
    let mounted=true;
    let requestVersion=0;
    let currentController:AbortController|null=null;
    const load=async()=>{
      currentController?.abort();
      const controller=new AbortController();
      currentController=controller;
      const request=++requestVersion;
      const timeout=window.setTimeout(()=>controller.abort(),CONTEXT_REQUEST_TIMEOUT_MS);
      setState(previous=>lastVerified.current
        ?previous==="ready"&&Date.now()-lastVerified.current.asOf<=MAX_CONTEXT_AGE_MS?"ready":"stale"
        :"loading");
      try{
        const response=await fetch("/api/eye-lite-context",{signal:controller.signal,cache:"no-store"});
        if(!response.ok)throw Error("UPSTREAM_"+response.status);
        const payload=cleanData(await response.json());
        if(!mounted||request!==requestVersion||controller.signal.aborted)return;
        lastVerified.current=payload;
        setData(payload);
        setState(Date.now()-payload.asOf<=MAX_CONTEXT_AGE_MS?"ready":"stale");
      }catch{
        if(!mounted||request!==requestVersion)return;
        // Includes actual HTTP failures, network failures and our 12s timeout.
        // The previous verified snapshot is explicitly STALE, never live.
        setState(lastVerified.current?"stale":"error");
      }finally{
        window.clearTimeout(timeout);
        if(currentController===controller)currentController=null;
      }
    };
    void load();
    const interval=window.setInterval(()=>{void load();},4*60*1000);
    return()=>{mounted=false;requestVersion++;currentController?.abort();window.clearInterval(interval);};
  },[nonce]);
  return {data,state,reload:()=>{setState(lastVerified.current?"stale":"loading");refresh(x=>x+1);}};
}
const fmt=(at:number,ru:boolean)=>{
  if(!Number.isFinite(at)||at<=0)return "—";
  return new Date(at).toLocaleString(ru?"ru-RU":"en-GB",{
    timeZone:"UTC",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"})+" UTC";
};
const statusName=(state:string,ru:boolean)=>state==="READY"?(ru?"Данные получены":"Loaded"):state==="EMPTY"?
  (ru?"Нет записей":"No records"):(ru?"Недоступно":"Unavailable");

export function VetoEyePulseStrip({data,state,ru}:{
  data:EyeLiveContext;state:LoadState;ru:boolean;
}){
  return <section className="vel-pulse-strip" aria-label={ru?"Состояние мировых источников":"World source status"}>
    <div className="vel-stat">
      <Newspaper size={17} aria-hidden="true"/>
      <span><strong>{state==="loading"?"…":data.sources.news==="READY"?data.news.length:"—"}</strong>
        <small>{ru?"Заголовков в выборке":"News in sample"}</small></span>
      <i data-available={state==="ready"&&data.sources.news==="READY"}/>
    </div>
    <div className="vel-stat">
      <RadioTower size={17} aria-hidden="true"/>
      <span><strong>{state==="loading"?"…":data.sources.social==="READY"?data.social.length:"—"}</strong>
        <small>{ru?"Постов Bluesky":"Bluesky posts"}</small></span>
      <i data-available={state==="ready"&&data.sources.social==="READY"}/>
    </div>
    <div className="vel-stat">
      <Activity size={17} aria-hidden="true"/>
      <span><strong>{data.sentiment?.value??"—"}{data.sentiment?"/100":""}</strong>
        <small>{ru?"Страх и жадность (крипто)":"Crypto Fear & Greed"}</small></span>
      <i data-available={state==="ready"&&!!data.sentiment}/>
    </div>
    <div className="vel-stat vel-stat-connect">
      <ShieldCheck size={17} aria-hidden="true"/>
      <span><strong>{ru?"X не подключён":"X unavailable"}</strong><small>{ru?"Без выдуманных постов":"No simulated tweets"}</small></span>
      <i data-available={false}/>
    </div>
  </section>;
}

const checkLens:{[K in EyeTopic]:[string,string]}={
  MACRO:["Проверяйте экономические ожидания и решение ЦБ отдельно; сравните реакцию доходностей облигаций, DXY, золота и BTC.",
    "Check consensus and central-bank decisions separately; compare treasury yields, DXY, gold and BTC."],
  CRYPTO:["Сопоставляйте новость со спотовым объёмом, funding, открытым интересом и ликвидностью. Сам заголовок не доказывает направление рынка.",
    "Compare headlines with spot volume, funding, open interest and liquidity. A title is not directional evidence."],
  ENERGY:["Проверяйте нефтяные котировки, энергетическую инфляцию и ожидания ставок. Не приписывайте движение одному заголовку.",
    "Inspect oil prices, energy inflation and rates expectations; avoid single-headline causality."],
  GEOPOLITICS:["Уточняйте первоисточник, время и фактические ограничения; затем проверяйте сырьё, доллар и волатильность.",
    "Verify original statements, timing and actual restrictions; then inspect commodities, USD and volatility."],
  EQUITIES:["Проверяйте реальные отчёты, ожидания аналитиков и движение индексов; различайте реакцию сектора и рынка в целом.",
    "Check official earnings, consensus and index reactions; distinguish sector moves from broad market moves."],
  GENERAL:["Первый шаг — прочитать первоисточник и установить, какие финансовые активы действительно связаны с событием.",
    "First read the original source and establish whether any financial assets are actually relevant."],
};
const lenses:Record<EyeTopic,string[]>={MACRO:["ФРС / ставки","USD / UST","Золото / BTC"],CRYPTO:["Крипторынок","BTC / ETH","Ликвидность"],
  ENERGY:["Энергетика","Нефть","Инфляционные ожидания"],GEOPOLITICS:["Геополитика","Сырьё","Риск-аппетит"],
  EQUITIES:["Фондовый рынок","Индексы","Риск-активы"],GENERAL:["Событие","Первоисточник","Рыночные данные"]};
const lensesEn:Record<EyeTopic,string[]>={MACRO:["Fed / rates","USD / UST","Gold / BTC"],CRYPTO:["Crypto","BTC / ETH","Liquidity"],
  ENERGY:["Energy","Oil","Inflation"],GEOPOLITICS:["Geopolitics","Commodities","Risk appetite"],
  EQUITIES:["Equities","Indices","Risk assets"],GENERAL:["Event","Primary source","Market data"]};
// Presentation-only deduplication. Do not infer common events from similar headlines.
function publicationKey(article:EyeHeadline):string {
  try {
    const url=new URL(article.url);
    url.hash="";
    return url.href;
  } catch { return article.url; }
}
function uniquePublications(articles:EyeHeadline[]):EyeHeadline[]{
  const byUrl=new Map<string,EyeHeadline>();
  for(const article of articles){
    const key=publicationKey(article), previous=byUrl.get(key);
    if(!previous || (article.timestampBasis==="PUBLISHER_PUBLISHED" && previous.timestampBasis!=="PUBLISHER_PUBLISHED"))
      byUrl.set(key,article);
  }
  return Array.from(byUrl.values());
}
const filters:EyeTopic[]=["MACRO","CRYPTO","GEOPOLITICS","ENERGY","EQUITIES","GENERAL"];

export function VetoEyeContextBoard({data,state,reload,ru,selectedNewsId,onNewsSelect}:{
  data:EyeLiveContext;state:LoadState;reload:()=>void;ru:boolean;
  selectedNewsId:string;onNewsSelect:(id:string)=>void;
}){
  const [tab,setTab]=useState<"news"|"social">("news");
  const [topic,setTopic]=useState<EyeTopic|"ALL">("ALL");
  const [query,setQuery]=useState("");
  const [more,setMore]=useState(false);
  const [order,setOrder]=useState<"recent"|"research">("research");
  const publications=useMemo(()=>uniquePublications(data.news),[data.news]);
  const list=useMemo(()=>{
    const candidates=publications.filter(article=>(topic==="ALL"||article.topic===topic)&&
      (!query||article.title.toLowerCase().includes(query.toLowerCase())||article.source.toLowerCase().includes(query.toLowerCase())));
    candidates.sort((a,b)=>(order==="research"?eyeHeadlinePriority(b)-eyeHeadlinePriority(a):0)||b.publishedAt-a.publishedAt||a.id.localeCompare(b.id));
    return candidates;
  },[publications,topic,query,order]);
  const requested=data.news.find(x=>x.id===selectedNewsId);
  const selected=(requested?list.find(x=>publicationKey(x)===publicationKey(requested)):null)??list[0]??null;
  const social=data.social.filter(x=>!query||x.text.toLowerCase().includes(query.toLowerCase())||
    x.author.toLowerCase().includes(query.toLowerCase()));
  const topTopics=filters.map(cat=>({cat,count:publications.filter(x=>x.topic===cat).length})).filter(x=>x.count>0)
    .sort((a,b)=>b.count-a.count).slice(0,3);
  const sourceTime=fmt(data.asOf,ru);
  const sourceKind=(article:EyeHeadline)=>article.sourceAdapterId?EYE_SOURCE_REGISTRY[article.sourceAdapterId]?.kind:undefined;
  const clockLabel=(article:EyeHeadline)=>article.timestampBasis==="PUBLISHER_PUBLISHED"?(ru?"Публикация":"Published"):article.timestampBasis==="INDEX_FIRST_SEEN"?(ru?"Индексация":"First indexed"):(ru?"Время источника":"Source time");
  const receipts=readEyeSourceReceipts(data.sourceReceipts,data.asOf);
  const availableReceipts=receipts.filter(x=>x.status!=="UNAVAILABLE").length;
  return <section className="vel-context-board" id="eye-lite-context" aria-label={ru?"Глобальные новости и рыночный контекст":"Global news and market context"}>
    <div className="vel-context-heading">
      <div><span className="vel-section-kicker"><Sparkles size={14} aria-hidden="true"/> {ru?"VETO / ГЛОБАЛЬНЫЙ КОНТЕКСТ":"VETO / GLOBAL CONTEXT"}</span>
        <h2>{ru?"Контекст вокруг рынка":"Context around the market"}</h2>
        <p>{ru?"Новости, открытые обсуждения и наблюдаемое настроение крипторынка. Факты отдельно от гипотез.":
          "Public headlines, discussion and observed crypto sentiment. Facts and hypotheses kept separate."}</p></div>
      <div className="vel-context-updated"><span><Clock3 size={13} aria-hidden="true"/>{state==="ready"?sourceTime:state==="stale"?(ru?"Последний проверенный снимок: ":"Last verified snapshot: ")+sourceTime:state==="error"?(ru?"Источник недоступен":"Source unavailable"):(ru?"Проверяем источники":"Checking sources")}</span>
        <button type="button" onClick={reload} title={ru?"Обновить":"Refresh"} aria-label={ru?"Обновить данные":"Refresh context"}><RefreshCw size={16}/></button></div>
    </div>
    {state==="stale"?<div className="vel-data-empty" role="status">
      <CircleAlert size={17} aria-hidden="true"/>
      {ru?"Источник сейчас не подтверждён. Показан предыдущий проверенный снимок, не LIVE.":"Source is not currently verified. Showing a previous verified snapshot, not LIVE."}
      <button type="button" onClick={reload}>{ru?"Повторить":"Retry"}</button>
    </div>:null}
    <details className="vel-source-registry">
      <summary>{ru?"Реестр источников":"Source registry"} · {state==="ready"&&receipts.length?availableReceipts+"/"+Object.keys(EYE_SOURCE_REGISTRY).length:(ru?"Нет актуального отчёта":"No current receipt")}</summary>
      <p>{ru?"Статусы последней попытки получения. Число записей до общего объединения; доступность не подтверждает факты или права коммерческого использования.":"Last collection attempt. Counts before global deduplication; availability does not verify claims or commercial usage rights."}</p>
      {receipts.length?<ul>{receipts.map(receipt=><li key={receipt.id}><div><strong>{EYE_SOURCE_REGISTRY[receipt.id].name}</strong><small>{fmt(receipt.checkedAt,ru)}{state!=="ready"?(ru?" · старый отчёт":" · prior receipt"):""}</small></div><div><span>{statusName(receipt.status,ru)}{receipt.acceptedCount!==null?" · "+receipt.acceptedCount:""}</span><small>{ru?"Лицензия: требует проверки":"Licensing: review required"}</small></div></li>)}</ul>:<p>{ru?"Детальные статусы пока отсутствуют.":"Detailed receipts are unavailable."}</p>}
    </details>
    <div className="vel-context-top">
      <article className="vel-overview-card">
        <div className="vel-card-heading"><Globe2 size={16} aria-hidden="true"/>{ru?"Что в информационном поле":"What the sources cover"}</div>
        {topTopics.length?<div className="vel-topic-list">{topTopics.map(x=>
          <button type="button" key={x.cat} onClick={()=>{setTab("news");setTopic(x.cat);setMore(false);}}>
            <span>{eyeTopicLabel(x.cat,ru)}</span><strong>{x.count}</strong></button>)}</div>:
          <p className="vel-muted">{state==="loading"?(ru?"Получаем данные…":"Loading…"):(ru?"Новостная лента пока недоступна.":"No available news items.")}</p>}
        <small>{ru?"Частоты тем только среди полученных публикаций, не оценка влияния на рынок.":"Topic counts within retrieved headlines only, not a measure of market impact."}</small>
      </article>
      <article className="vel-sentiment-card">
        <div className="vel-card-heading"><Activity size={16} aria-hidden="true"/>{ru?"Настроение крипторынка":"Crypto market sentiment"}</div>
        {data.sentiment?<><div className="vel-sentiment-main"><strong>{data.sentiment.value}<span>/100</span></strong>
          <span>{eyeSentimentLabel(data.sentiment.value,ru)}</span></div>
          <div className="vel-sentiment-scale" role="img" aria-label={(ru?"Страх и жадность: ":"Fear & Greed: ")+data.sentiment.value}>
            <i style={{left:data.sentiment.value+"%"}}/></div>
          <small>{ru?"Последнее наблюдение: ":"Latest reading: "}{fmt(data.sentiment.publishedAt,ru)}</small></>:
          <div className="vel-data-empty"><CircleAlert size={16}/>{ru?"Индекс сейчас недоступен.":"Index currently unavailable."}</div>}
        <a href="https://alternative.me/crypto/fear-and-greed-index/" target="_blank" rel="noopener noreferrer">
          {ru?"Источник: Alternative.me · криптоиндекс, не X":"Source: Alternative.me · crypto index, not X"}<ArrowUpRight size={13}/></a>
      </article>
      <article className="vel-research-card">
        <div className="vel-card-heading"><Link2 size={16} aria-hidden="true"/>{ru?"Как проверять влияние":"Test market impact"}</div>
        <div className="vel-research-chain"><span>{ru?"Источник":"Source"}</span><b>→</b><span>{ru?"Гипотеза":"Hypothesis"}</span><b>→</b><span>{ru?"Реакция":"Reaction"}</span></div>
        <p>{ru?"Связь новости с активом — тема для исследования, а не прогноз. Сравнивайте время публикации, ожидания и реальные цены.":
          "An asset link is a research lead, not a forecast. Compare release time, consensus and actual prices."}</p>
        <Link to="/veto-charts">{ru?"Перейти к графику":"Open trading charts"}<ArrowUpRight size={14}/></Link>
      </article>
    </div>
    <div className="vel-brief-layout">
      <div className="vel-feed-panel">
        <div className="vel-feed-header">
          <div><span className="vel-section-kicker">{ru?"ЛЕНТА МИРОВЫХ СОБЫТИЙ":"INTELLIGENCE FEED"}</span><h3>{ru?"Лента событий":"Event feed"}</h3></div>
          <div className="vel-feed-tabs" role="group" aria-label={ru?"Тип информации":"Information type"}>
            <button type="button" aria-pressed={tab==="news"} onClick={()=>{setTab("news");setMore(false);}}><Newspaper size={14}/>{ru?"Новости":"News"}</button>
            <button type="button" aria-pressed={tab==="social"} onClick={()=>{setTab("social");setMore(false);}}><RadioTower size={14}/>{ru?"Соцсети":"Social"}</button>
          </div>
        </div>
        <div className="vel-news-filter">
          <label><Search size={14} aria-hidden="true"/><input type="search" value={query} onChange={e=>setQuery(e.target.value)}
            placeholder={ru?"Заголовок или источник":"Headline or source"} aria-label={ru?"Поиск по ленте":"Search feed"}/></label>
          {tab==="news"?<div className="vel-topic-filters"><button type="button" aria-pressed={topic==="ALL"} onClick={()=>setTopic("ALL")}>{ru?"Все":"All"}</button>
            {filters.map(t=><button key={t} type="button" aria-pressed={topic===t} onClick={()=>setTopic(t)}>{eyeTopicLabel(t,ru)}</button>)}</div>:null}
        </div>
        {tab==="news"&&<div className="vel-topic-filters" role="group" aria-label={ru?"Порядок новостей":"News ordering"}>
          <button type="button" aria-pressed={order==="research"} onClick={()=>{setOrder("research");setMore(false);}}>{ru?"Приоритет исследования":"Research priority"}</button>
          <button type="button" aria-pressed={order==="recent"} onClick={()=>{setOrder("recent");setMore(false);}}>{ru?"По времени":"By time"}</button>
          <small>{list.length} / {publications.length} · {ru?"уникальные публикации":"unique publications"}</small>
        </div>}
        <div className="vel-feed-items">
          {tab==="news"?list.slice(0,more?15:6).map(item=>
            <article key={item.id} className="vel-news-item" data-selected={selected?.id===item.id}>
              <button type="button" onClick={()=>onNewsSelect(item.id)} aria-pressed={selected?.id===item.id}>
                <span className="vel-news-meta"><b>{eyeTopicLabel(item.topic,ru)}</b><span>{item.source}{sourceKind(item)==="OFFICIAL_PUBLICATION"?(ru?" · Официальный источник":" · Official source"):""}</span><time>{clockLabel(item)} · {fmt(item.publishedAt,ru)}</time></span>
                <strong lang={item.language==="Russian"?"ru":item.language==="English"?"en":undefined}>{item.title}</strong>
                <small>{ru?(item.language==="Russian"?"Оригинал на русском · ":item.language==="English"?"Оригинал на английском · ":"Оригинальный заголовок · "):"Original headline · "}{item.assets.length?
                  (ru?"Темы для проверки: ":"Research assets: ")+item.assets.join(" · "):
                  (ru?"Связь с активами не установлена":"No asset link identified")}</small>
              </button>
              <a href={item.url} target="_blank" rel="noopener noreferrer" aria-label={ru?"Открыть оригинал новости":"Open news source"}><ExternalLink size={16}/></a>
            </article>
          ):tab==="social"?social.slice(0,more?10:5).map(post=>
            <article className="vel-social-item" key={post.id}>
              <div className="vel-social-avatar" aria-hidden="true">@</div>
              <div><span><strong>@{post.author}</strong><time>{fmt(post.publishedAt,ru)}</time></span>
                <p>{post.text}</p><small>{ru?"Открытая дискуссия · не проверенная новость":"Public discussion · unverified claim"} · ♥ {post.likes}</small></div>
              <a href={post.url} target="_blank" rel="noopener noreferrer" aria-label={ru?"Открыть оригинальный пост":"Open original post"}><ExternalLink size={15}/></a>
            </article>
          ):null}
          {(tab==="news"?list.length:social.length)===0?<div className="vel-data-empty"><CircleAlert size={17}/>
            {state==="loading"?(ru?"Загружаем источники…":"Loading sources…"):state==="error"?
              (ru?"Не удалось загрузить контекст.":"Context feed unavailable."):
              (ru?"По этому фильтру подтверждённых записей нет.":"No available entries in this filter.")}</div>:null}
        </div>
        {(tab==="news"?list.length:social.length)>(tab==="news"?6:5)?
          <button className="vel-feed-more" onClick={()=>setMore(x=>!x)} type="button">{more?(ru?"Свернуть":"Show less"):(ru?"Ещё записи":"More entries")}<ChevronDown size={14}/></button>:null}
        <footer className="vel-feed-disclosure"><ShieldCheck size={15}/>
          {tab==="news"?(ru?"Приоритет — редакционная сортировка, не оценка влияния на рынок. Разные источники не объединяются по похожести заголовков.":"Priority is editorial ordering, not a market-impact estimate. Similar headlines from different URLs are not merged."):
            (ru?"Bluesky — пользовательские сообщения. X/Twitter не подключён.":"Bluesky public posts. X/Twitter not connected.")}</footer>
      </div>
      <aside className="vel-impact-panel" aria-label={ru?"Проверка рыночных связей":"Market relationship explorer"}>
        <div className="vel-card-heading"><BookOpenCheck size={17}/>{ru?"Контекст выбранной новости":"Selected headline context"}</div>
        {selected&&tab==="news"?<div className="vel-impact-selection">
          <span className="vel-impact-source">{selected.source} · {fmt(selected.publishedAt,ru)}</span>
          <h3>{eyeTopicLabel(selected.topic,ru)}</h3>
          <p>{selected.title}</p><p className="vel-impact-advice">{checkLens[selected.topic][ru?0:1]}</p>
          <div className="vel-relations" aria-label={ru?"Гипотезы для проверки":"Research links"}>
            {(selected.topic==="CRYPTO"?[
              (ru?lenses:lensesEn).CRYPTO[0]??"Crypto",
              selected.assets.length?selected.assets.join(" / "):(ru?"Конкретный актив не установлен":"No named asset"),
              (ru?lenses:lensesEn).CRYPTO[2]??"Liquidity"
            ]:(ru?lenses:lensesEn)[selected.topic]).map((label,i)=><div key={label}>
              <span className={i===2?"vel-relation-highlight":""}>{label}</span>
              {i!==2?<i aria-hidden="true">↓</i>:null}</div>)}
          </div>
          <div className="vel-context-hypothesis"><CircleAlert size={16}/>{ru?
            "Это семантическая классификация заголовка, а не AI-прогноз и не доказанная корреляция.":
            "Keyword classification only — neither AI prediction nor established correlation."}</div>
          <a href={selected.url} target="_blank" rel="noopener noreferrer">{ru?"Читать первоисточник":"Read original source"}<ExternalLink size={14}/></a>
        </div>:<p className="vel-muted">{tab==="social"?(ru?"Сообщения соцсетей — не доказательства. Проверяйте информацию по первоисточникам.":
          "Social posts are unverified; confirm claims with original sources."):
          (ru?"Выберите новость из ленты слева, чтобы изучить её тему и возможные связи.":"Select a headline to examine themes and candidate links.")}</p>}
        <div className="vel-impact-status"><div><span>{ru?"Лента новостей":"News feed"}</span><strong data-state={state==="ready"?data.sources.news:"UNAVAILABLE"}>{state==="stale"?(ru?"Снимок устарел":"Stale snapshot"):statusName(data.sources.news,ru)}</strong></div>
          <div><span>Bluesky</span><strong data-state={state==="ready"?data.sources.social:"UNAVAILABLE"}>{state==="stale"?(ru?"Снимок устарел":"Stale snapshot"):statusName(data.sources.social,ru)}</strong></div>
          <div><span>X / Twitter</span><strong data-state="UNAVAILABLE">{ru?"Не подключено":"Not connected"}</strong></div>
          <div><span>{ru?"Криптоиндекс":"Crypto index"}</span><strong data-state={state==="ready"?data.sources.sentiment:"UNAVAILABLE"}>{state==="stale"?(ru?"Снимок устарел":"Stale snapshot"):statusName(data.sources.sentiment,ru)}</strong></div></div>
      </aside>
    </div>
  </section>;
}
