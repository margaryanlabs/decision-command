import {useEffect,useMemo,useState} from "react";
import {Activity,ArrowDownRight,ArrowUpRight,ChevronDown,ChevronLeft,ChevronRight,Clock3,ExternalLink,Globe2,Landmark,Newspaper,RadioTower,ShieldCheck,SlidersHorizontal} from "lucide-react";
import {eyeSentimentLabel,eyeTopicLabel,eyeHeadlinePriority,type EyeHeadline,type EyeLiveContext,type EyeTopic} from "@/domain/eye-lite-context";
import {classifyEyePriority,priorityName} from "@/domain/eye-lite-priority";
import type {WorldEvent,WorldFeedStatus} from "@/components/world/use-world-events";

type Channel="headlines"|"social"|"planet"|"sources";
type GeoMode="policy"|"world";
const channels:readonly {id:Channel;ru:string;en:string}[]=[
  {id:"headlines",ru:"Новости",en:"News"},
  {id:"social",ru:"Обсуждения",en:"Social"},
  {id:"planet",ru:"События",en:"Events"},
  {id:"sources",ru:"Источники",en:"Sources"},
];
const formatDate=(value:number,ru:boolean)=>{
  if(!Number.isFinite(value)||value<=0)return "—";
  return new Date(value).toLocaleString(ru?"ru-RU":"en-GB",
    {timeZone:"UTC",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"})+" UTC";
};
const geoName=(title:string,ru:boolean)=>{
  if(!ru)return title;
  const earthquake=title.match(/^M\s*([\d.]+)\s*-\s*(.*)$/i);
  if(earthquake)return "Землетрясение M"+earthquake[1]+": "+earthquake[2];
  return title.replace(/Tropical Storm /i,"Тропический шторм ")
    .replace(/Wildfire/i,"Лесной пожар").replace(/Volcano/i,"Вулкан");
};
const originTitle=(item:EyeHeadline,ru:boolean)=>ru&&item.language!=="Russian"?"Оригинал · EN":"";
const formatCount=(status:string,count:number,ru:boolean)=>status==="READY"?String(count):status==="EMPTY"?"0":ru?"н/д":"n/a";

export function VetoEyeGlobeBriefing({
  ru,context,ready,observations,worldFeeds,policyCount,layer,onChangeLayer,onSelectGeo,onInspect,
}:{
  ru:boolean;
  context:EyeLiveContext;
  ready:boolean;
  observations:readonly WorldEvent[];
  worldFeeds:readonly WorldFeedStatus[];
  policyCount:number;
  layer:GeoMode;
  onChangeLayer:(mode:GeoMode)=>void;
  onSelectGeo:(event:WorldEvent)=>void;
  onInspect:(id:string)=>void;
}){
  const [channel,setChannel]=useState<Channel>("headlines");
  const [expanded,setExpanded]=useState(false);
  const [topic,setTopic]=useState<EyeTopic|"ALL">("ALL");
  const [index,setIndex]=useState(0);
  const [socialIndex,setSocialIndex]=useState(0);
  const news=useMemo(()=>{
    const candidates=context.news.filter(item=>topic==="ALL"||item.topic===topic);
    const sorted=[...candidates];
    // Leading story is selected by documented editorial heuristics, not perceived impact.
    // Do not elevate an isolated hacking story over macro releases by language alone.
    if(topic==="ALL")sorted.sort((a,b)=>eyeHeadlinePriority(b)-eyeHeadlinePriority(a)||b.publishedAt-a.publishedAt);
    else sorted.sort((a,b)=>b.publishedAt-a.publishedAt);
    return sorted;
  },[context.news,topic,ru]);
  useEffect(()=>setIndex(0),[topic,ru,context.news]);
  // A selected category must never make a healthy feed look unavailable.
  // Reset to the complete source sample if that category disappears on refresh.
  useEffect(()=>{
    if(topic!=="ALL"&&context.news.length>0&&!context.news.some(item=>item.topic===topic)){
      setTopic("ALL");
    }
  },[topic,context.news]);
  const article=news[index]??news[0]??null;
  const post=context.social[socialIndex]??context.social[0]??null;
  const geo=observations.slice(0,7);
  const availableWorld=worldFeeds.filter(f=>f.state==="ready").length;
  const sliceTime=ready?formatDate(context.asOf,ru):(ru?"Сбор данных…":"Fetching sources…");
  const navigate=(direction:number)=>{
    if(channel==="headlines"&&news.length)setIndex(i=>(i+direction+news.length)%news.length);
    if(channel==="social"&&context.social.length)setSocialIndex(i=>(i+direction+context.social.length)%context.social.length);
  };
  return <aside className="vel-radar" data-channel={channel} data-expanded={expanded} aria-label={ru?"Центр наблюдения на глобусе":"On-globe live context console"}
    onPointerDown={e=>e.stopPropagation()} onPointerMove={e=>e.stopPropagation()} onPointerUp={e=>e.stopPropagation()}>
    <div className="vel-radar-top">
      <span className="vel-radar-eyebrow"><i aria-hidden="true"/>{ru?"VETO / ОБЗОР СОБЫТИЙ":"VETO / EVENT BRIEF"}</span>
      <span className="vel-radar-stamp"><Clock3 size={12}/>{sliceTime}</span>
      <button type="button" className="vel-radar-collapse" aria-expanded={expanded} onClick={()=>setExpanded(x=>!x)}
        aria-label={expanded?(ru?"Свернуть панель":"Collapse panel"):(ru?"Развернуть панель":"Expand panel")}>
        <ChevronDown size={15}/></button>
    </div>
    <div className="vel-radar-peek" aria-hidden={expanded}>
      <span className="vel-radar-peek-eyebrow">
        <Newspaper size={12} aria-hidden="true"/>
        {article?eyeTopicLabel(article.topic,ru):(ready?(ru?"Нет новых публикаций":"No fresh headlines"):(ru?"Обновляем источники":"Updating sources"))}
        <span aria-hidden="true">·</span>
        {article?.source??(ru?"Проверка":"Checking")}
      </span>
      <div className="vel-radar-peek-headline">
        {article?<span className="vel-radar-priority" data-tier={classifyEyePriority(article,context.asOf||Date.now()).level}>
          {priorityName(classifyEyePriority(article,context.asOf||Date.now()).level,ru)}</span>:null}
        <strong lang={article?.language==="Russian"?"ru":"en"}>{article?.title??(ru?"Проверяем свежие новости и контекст":"Checking fresh news and context")}</strong>
      </div>
      <span className="vel-radar-peek-tail">{context.news.length} {ru?"новостей":"headlines"} · {context.sentiment?context.sentiment.value+"/100 "+eyeSentimentLabel(context.sentiment.value,ru):(ru?"индекс недоступен":"sentiment unavailable")}</span>
      <button type="button" onClick={()=>setExpanded(true)} aria-label={ru?"Открыть обзор событий":"Open event briefing"}>{ru?"Открыть":"Open"} <ChevronDown size={13}/></button>
    </div>
    <div className="vel-radar-numbers" role="status" aria-label={ru?"Обзор проверенных данных":"Verified data overview"}>
      <span><Newspaper size={12}/><b>{formatCount(context.sources.news,context.news.length,ru)}</b>{ru?"новостей":"news"}</span>
      <span><RadioTower size={12}/><b>{formatCount(context.sources.social,context.social.length,ru)}</b>{ru?"соцпостов":"posts"}</span>
      <span><Globe2 size={12}/><b>{observations.length}</b>{ru?"наблюдений":"events"}</span>
    </div>
    <div className="vel-radar-tabs" role="tablist" aria-label={ru?"Информационный слой":"Information layer"}>
      {channels.map(x=><button type="button" role="tab" id={"vel-radar-tab-"+x.id}
        aria-selected={channel===x.id} aria-controls="vel-radar-content" key={x.id} onClick={()=>setChannel(x.id)}>{ru?x.ru:x.en}</button>)}
    </div>
    <div id="vel-radar-content" className="vel-radar-body" role="tabpanel" aria-labelledby={"vel-radar-tab-"+channel}>
      {channel==="headlines"?<>
        <div className="vel-radar-section-title">
          <span>{ru?"В МИРОВОЙ ПОВЕСТКЕ":"GLOBAL HEADLINES"}</span>
          <span>{news.length?((index%news.length)+1)+"/"+news.length:"—"}</span>
        </div>
        {article?<div className="vel-radar-feature" key={article.id}>
          <div className="vel-radar-meta"><span>{eyeTopicLabel(article.topic,ru)}</span><time>{formatDate(article.publishedAt,ru)}</time></div>
          <strong lang={article.language==="Russian"?"ru":"en"}>{article.title}</strong>
          <small>{originTitle(article,ru)} {article.source}</small>
          <div className="vel-radar-relations">
            <span>{ru?"Тема":"Topic"}: {eyeTopicLabel(article.topic,ru)}</span>
            <span className="vel-radar-arrow" aria-hidden="true">→</span>
            <span>{article.assets.length?article.assets.join(" / "):(ru?"Актив не определён":"No asset match")}</span>
          </div>
          <p>{ru?"Связь тематическая, а не доказанное влияние на цену.":"Topic association only, not proven price impact."}</p>
          <div className="vel-radar-actions">
            <button type="button" onClick={()=>onInspect(article.id)}>{ru?"Изучить контекст":"Inspect context"}<ArrowDownRight size={13}/></button>
            <a href={article.url} target="_blank" rel="noopener noreferrer" aria-label={ru?"Открыть оригинал новости":"Open original news"}><ExternalLink size={14}/></a>
          </div>
        </div>:<p className="vel-radar-empty">{ready?(ru?(context.news.length?"По этой теме нет публикаций. Выберите «Все темы».":"Свежие публикации пока недоступны."):
            (context.news.length?"No headlines in this category. Select All topics.":"Fresh headlines are currently unavailable.")):
          (ru?"Проверяем доступность источников…":"Checking source availability…")}</p>}
        <div className="vel-radar-feature-nav">
          <button type="button" onClick={()=>navigate(-1)} disabled={news.length<2} aria-label={ru?"Предыдущая новость":"Previous headline"}><ChevronLeft size={14}/></button>
          <div className="vel-radar-filter">
            <SlidersHorizontal size={12}/>
            <select value={topic} onChange={e=>setTopic(e.target.value as EyeTopic|"ALL")} aria-label={ru?"Фильтр новостей по теме":"Filter headline topic"}>
              <option value="ALL">{ru?"Все темы":"All topics"}</option>
              {(["MACRO","CRYPTO","GEOPOLITICS","ENERGY","EQUITIES","GENERAL"] as EyeTopic[]).map(t=>{
                const count=context.news.filter(x=>x.topic===t).length;
                return <option key={t} value={t} disabled={count===0}>{eyeTopicLabel(t,ru)} ({count})</option>;
              })}
            </select>
          </div>
          <button type="button" onClick={()=>navigate(1)} disabled={news.length<2} aria-label={ru?"Следующая новость":"Next headline"}><ChevronRight size={14}/></button>
        </div>
      </>:null}
      {channel==="social"?<>
        <div className="vel-radar-section-title"><span>{ru?"ОТКРЫТОЕ ОБСУЖДЕНИЕ":"PUBLIC DISCUSSION"}</span><span>Bluesky</span></div>
        {post?<div className="vel-radar-feature">
          <div className="vel-radar-meta"><span>@{post.author}</span><time>{formatDate(post.publishedAt,ru)}</time></div>
          <p className="vel-radar-social-text">{post.text}</p>
          <small>{ru?"Мнение автора, не подтверждённый факт":"User opinion, not verified reporting"}</small>
          <div className="vel-radar-actions"><span>♥ {post.likes}</span>
            <a href={post.url} target="_blank" rel="noopener noreferrer">{ru?"Пост":"Post"}<ArrowUpRight size={13}/></a>
          </div></div>:<p className="vel-radar-empty">{ru?"Нет подходящих открытых сообщений.":"No relevant public posts available."}</p>}
        <div className="vel-radar-feature-nav"><button type="button" onClick={()=>navigate(-1)} disabled={context.social.length<2} aria-label={ru?"Назад":"Previous"}><ChevronLeft size={14}/></button>
          <small>{ru?"X/Twitter не подключён":"X/Twitter not connected"}</small>
          <button type="button" onClick={()=>navigate(1)} disabled={context.social.length<2} aria-label={ru?"Вперёд":"Next"}><ChevronRight size={14}/></button></div>
      </>:null}
      {channel==="planet"?<>
        <div className="vel-radar-section-title"><span>{ru?"НАБЛЮДЕНИЯ NASA / USGS":"NASA / USGS OBSERVATIONS"}</span><span>{observations.length}</span></div>
        <div className="vel-radar-layer-switch" role="group" aria-label={ru?"Слой глобуса":"Globe layer"}>
          <button type="button" aria-pressed={layer==="policy"} onClick={()=>onChangeLayer("policy")}><Landmark size={13}/>{ru?"Финансы":"Finance"} · {policyCount}</button>
          <button type="button" aria-pressed={layer==="world"} onClick={()=>onChangeLayer("world")}><Globe2 size={13}/>{ru?"Мир":"Earth"} · {observations.length}</button>
        </div>
        <div className="vel-radar-geo">
          {geo.length?geo.slice(0,expanded?5:2).map(event=><button type="button" key={event.id} onClick={()=>{onChangeLayer("world");onSelectGeo(event);}}>
            <span>{event.source} · {formatDate(event.observedAt,ru)}</span>
            <strong>{geoName(event.title,ru)}</strong>
            <small>{event.latitude.toFixed(1)}°, {event.longitude.toFixed(1)}°</small>
          </button>):<p className="vel-radar-empty">{ru?"Подтверждённых наблюдений нет.":"No confirmed observations."}</p>}
        </div>
        <small className="vel-radar-note">{ru?"Координаты относятся к природным событиям, а не к движению капитала.":
          "Coordinates locate natural events, not financial flows."}</small>
      </>:null}
      {channel==="sources"?<>
        <div className="vel-radar-section-title"><span>{ru?"ПРОИСХОЖДЕНИЕ ДАННЫХ":"SOURCE LEDGER"}</span><ShieldCheck size={14}/></div>
        <div className="vel-radar-ledger">
          <div><span>{ru?"Финансовые новости":"Financial news"}</span><b data-state={context.sources.news}>{context.sources.news==="READY"?(ru?"Получено":"Ready"):(ru?"Недоступно":"Unavailable")}</b></div>
          <div><span>Bluesky</span><b data-state={context.sources.social}>{context.sources.social==="READY"?(ru?"Получено":"Ready"):(ru?"Недоступно":"Unavailable")}</b></div>
          <div><span>Fear & Greed</span><b data-state={context.sources.sentiment}>{context.sentiment?context.sentiment.value+"/100":(ru?"Нет данных":"Unavailable")}</b></div>
          <div><span>NASA / USGS</span><b data-state={availableWorld>0?"READY":"UNAVAILABLE"}>{availableWorld}/2</b></div>
          <div><span>{ru?"Публикации регуляторов":"Regulator releases"}</span><b>{policyCount}</b></div>
          <div><span>X / Twitter</span><b data-state="UNAVAILABLE">{ru?"Не подключён":"Not connected"}</b></div>
        </div>
        <small className="vel-radar-note">{ru?"Нет данных — нет сигнала. Все названия и даты берутся из открытых источников.":
          "Unavailable means no signal. Titles and timestamps come from public sources."}</small>
      </>:null}
    </div>
    <div className="vel-radar-bottom">
      <span><Activity size={13}/>{ru?"Настроение крипторынка":"Crypto sentiment"}</span>
      <strong>{context.sentiment?context.sentiment.value+"/100 · "+eyeSentimentLabel(context.sentiment.value,ru):
        (ru?"Нет данных":"Unavailable")}</strong>
      <a href="https://alternative.me/crypto/fear-and-greed-index/" target="_blank" rel="noopener noreferrer"
        aria-label={ru?"Источник индекса страха и жадности":"Fear and Greed data source"}><ExternalLink size={13}/></a>
    </div>
  </aside>;
}
