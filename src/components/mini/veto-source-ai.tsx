/** Lazy, public VETO Eye source explanations for Telegram (no trading or user identity). */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ArrowRight, BrainCircuit, ExternalLink, Info, RotateCcw, Search, ShieldCheck } from "lucide-react";
import { useWorldEvents } from "@/components/world/use-world-events";
import { answerWorldQuestion } from "@/domain/veto-world-explainer";
import { getVetoEngineReadOnly } from "./veto-engine-readonly.functions";
import { explainEngineReadOnly,freshEnginePacket,type EngineReadOnlyPacket } from "@/domain/veto-engine-readonly";
import { routeVetoAiQuestion } from "@/domain/veto-ai-route";
import { usePublicEvidenceClock } from "./use-public-evidence-clock";
import { explainVetoChart } from "@/domain/veto-chart-explainer";
import { freshVetoChartAiHandoff,type VetoChartAiHandoff } from "@/domain/veto-chart-ai-handoff";
import { isChartEvidenceQuestion } from "@/domain/veto-chart-ai-intent";

const words=(ru:boolean,rus:string,eng:string)=>ru?rus:eng;
function SectionHeading({kicker,title,body}:{kicker:string;title:string;body?:string}){
  return <header className="vc-section-heading">
    <span className="vc-eyebrow">{kicker}</span><h2>{title}</h2>{body?<p>{body}</p>:null}
  </header>;
}
function Card({children,className=""}:{children:ReactNode;className?:string}){
  return <section className={"vc-card "+className}>{children}</section>;
}

export function SourceAI({ ru,active=true,initialQuestion,initialQuestionRevision=0,initialChartEvidence=null,onOpenChart }: {
 ru:boolean;active?:boolean;initialQuestion?:string;initialQuestionRevision?:number;
 initialChartEvidence?:VetoChartAiHandoff|null;onOpenChart?:(symbol:string)=>void;
}) {
  const [input, setInput] = useState("");
  const [question, setQuestion] = useState("");
  const [chartContextOpen,setChartContextOpen]=useState(false);
  const [engineRevision,setEngineRevision]=useState(0);
  useEffect(()=>{
   if(typeof initialQuestion==="string"&&initialQuestion.trim()){
    setQuestion(initialQuestion.trim().slice(0,300));
    setChartContextOpen(Boolean(initialChartEvidence));
    setInput("");
   }
  },[initialQuestion,initialQuestionRevision]);
  const intent=useMemo(()=>routeVetoAiQuestion(question),[question]);
  // Intent for candle research stays bound to the exact selected symbol;
  // technical follow-ups like "RSI?" need not repeat BTC on every turn.
  const chartQuestionActive=Boolean(chartContextOpen&&initialChartEvidence&&question&&
    (question===initialQuestion||
      isChartEvidenceQuestion(question,initialChartEvidence.symbol)));
  const symbol=chartQuestionActive?initialChartEvidence!.symbol:
    intent.kind==="ENGINE"?intent.symbol:null;
  const { events, feeds, refreshing } = useWorldEvents(Boolean(active&&question&&intent.kind==="WORLD"&&!chartQuestionActive));
  const worldNow=usePublicEvidenceClock(active&&intent.kind==="WORLD"&&!chartQuestionActive,15_000);
  // Independent foreground clock expires chart and core evidence even when
  // no database request is in flight (including after a Telegram tab resume).
  const clock=usePublicEvidenceClock(active&&Boolean(symbol));
  const [engine,setEngine]=useState<{key:string;packet:EngineReadOnlyPacket|null;busy:boolean}>({
    key:"",packet:null,busy:false,
  });
  useEffect(()=>{
    if(!active||!symbol||chartQuestionActive)return;
    const key=question+"/"+symbol;
    let cancelled=false,inFlight=false;
    const refresh=async()=>{
      if(cancelled||inFlight||document.visibilityState==="hidden")return;
      inFlight=true;
      setEngine(prev=>{
        const cached=prev.key===key&&freshEnginePacket(prev.packet,Date.now())?prev.packet:null;
        return {key,packet:cached,busy:true};
      });
      try{
        const packet=await getVetoEngineReadOnly({data:{symbol}});
        if(!cancelled)setEngine(prev=>{
          const verified=freshEnginePacket(packet,Date.now())?packet:null;
          const fallback=prev.key===key&&freshEnginePacket(prev.packet,Date.now())?prev.packet:null;
          // New OFFLINE/DEGRADED evidence overrides previous OBSERVED; a
          // network failure only preserves an otherwise fresh same-key row.
          return {key,packet:verified??fallback,busy:false};
        });
      }catch{
        if(!cancelled)setEngine(prev=>({
          key,
          packet:prev.key===key&&freshEnginePacket(prev.packet,Date.now())?prev.packet:null,
          busy:false,
        }));
      }finally{inFlight=false;}
    };
    void refresh();
    const timer=window.setInterval(()=>void refresh(),20_000);
    const onForeground=()=>{
      if(document.visibilityState==="visible")void refresh();
    };
    document.addEventListener("visibilitychange",onForeground);
    window.addEventListener("focus",onForeground);
    return ()=>{
      cancelled=true;window.clearInterval(timer);
      document.removeEventListener("visibilitychange",onForeground);
      window.removeEventListener("focus",onForeground);
    };
  },[question,symbol,engineRevision,active,chartQuestionActive]);
  const ready = feeds.some(f => f.state === "ready");
  const result=useMemo(()=>question&&intent.kind==="WORLD"&&!chartQuestionActive?
    answerWorldQuestion(question,events,feeds,ru,worldNow):null,
    [question,intent.kind,chartQuestionActive,events,feeds,ru,worldNow]);
  const engineKey=question+"/"+symbol;
  const currentPacket=active&&engine.key===engineKey&&freshEnginePacket(engine.packet,clock)?
    engine.packet:null;
  const chartEvidence=chartQuestionActive&&symbol&&
    freshVetoChartAiHandoff(initialChartEvidence,clock,symbol)?
    initialChartEvidence:null;
  const chartStructure=chartEvidence?
    explainVetoChart("EMA тренд",chartEvidence.analysis,{
      symbol:chartEvidence.symbol,interval:chartEvidence.interval,
    },ru):null;
  const chartMomentum=chartEvidence?
    explainVetoChart("RSI ATR",chartEvidence.analysis,{
      symbol:chartEvidence.symbol,interval:chartEvidence.interval,
    },ru):null;
  const chartResponse=chartEvidence?
    explainVetoChart(question,chartEvidence.analysis,{
      symbol:chartEvidence.symbol,interval:chartEvidence.interval,
    },ru):null;
  const initialChartQuestion=chartQuestionActive&&question===initialQuestion;
  const engineReply=symbol?chartQuestionActive?
    chartEvidence?initialChartQuestion?
      words(ru,"Исследование выше основано на закрытых свечах. Для уровней, Fibonacci и индикаторов используй вопросы ниже.",
        "The research above uses closed candles. Ask a follow-up about zones, Fibonacci or indicators below."):
      chartResponse?.answer??null:
      words(ru,"Срок действия наблюдений истёк. Обнови Chart для нового технического анализа.",
        "Evidence expired. Refresh Chart to request new technical analysis."):
  
    currentPacket?
    (intent.kind==="ENGINE"&&intent.representative?
      words(ru,"Проверка по BTC как примеру, не по всем активам. ","BTC is a sample, not the entire asset universe. "):"")+
    explainEngineReadOnly(currentPacket,ru):
    engine.key===engineKey&&engine.busy?
      words(ru,"Проверяем публичную проекцию оригинального VETO…","Checking original VETO public read model…"):
      words(ru,"Публичный контур движка недоступен. Это не торговый сигнал.","Engine public read model unavailable. No trading signal."):null;
  // Provenance is derived from the same fresh answer inputs; UI labels never
  // upgrade an unavailable Core or missing event to a verified source.
  const sourceStatus=chartQuestionActive?
    chartEvidence?
      words(ru,"Закрытые свечи · свежий проверенный снимок","Closed candles · fresh verified snapshot"):
      words(ru,"Снимок графика устарел","Chart snapshot expired"):
    intent.kind==="NEEDS_ASSET"?
      words(ru,"Требуется актив для проверки","Specify an asset to check"):
    intent.kind==="ENGINE"?
      currentPacket?
        words(ru,"Оригинальный Core · свежая публикация","Original Core · recent publication"):
        engine.busy?
          words(ru,"Проверяем доступность Core","Checking Core availability"):
          words(ru,"Core недоступен или источник устарел","Core unavailable or evidence stale"):
    refreshing?
      words(ru,"Проверяем публичные источники","Checking public sources"):
      (result?.evidence.length??0)>0?
        words(ru,"NASA / USGS · есть подтверждённые события","NASA / USGS · sourced events found"):
        ready?
          words(ru,"NASA / USGS · нет подходящих событий","NASA / USGS · no matching events"):
          words(ru,"Публичные источники недоступны","Public sources unavailable");
  return <>
    <SectionHeading kicker="VETO / AI" title={words(ru, "Спроси VETO", "Ask VETO")}
      body={words(ru,
       "Отвечаю по официальным NASA/USGS и публичным проекциям оригинального VETO. Если база недоступна или данные устарели — скажу об этом. Ни торговых разрешений, ни вымышленных прогнозов.",
       "I answer from official NASA/USGS data and original VETO public projections. If sources are unavailable or stale, I'll say so. No trading permission or invented forecast.")}/>
    <Card className="vc-ai-card">
      <div className="vc-ai-avatar"><BrainCircuit size={22}/></div>
      <div className="vc-ai-message"><b>VETO AI / SOURCE MODE</b>
        <p>{words(ru,"Спроси о BTC, состоянии VETO Engine, Market Safety или мировых событиях. Все ответы ограничены подтверждёнными публикациями.",
     "Ask about BTC, VETO Engine status, Market Safety or world events. Answers are limited to verifiable publications.")}</p>
      </div>
      {question ? <div className="vc-ai-source-state" role="status">
        <Info size={15}/><span>{sourceStatus}</span>
      </div> : null}
      {question ? <>{chartEvidence?<section className="vc-ai-chart-evidence"
        aria-label={words(ru,"Проверенное исследование Auto Chart","Verified Auto Chart research")}>
          <div className="vc-ai-chart-evidence__source"><ShieldCheck size={15}/> HYPERLIQUID / CLOSED CANDLES</div>
          <strong>{words(ru,"Исследование ","Research ")}{chartEvidence.symbol} · {chartEvidence.interval}</strong>
          <small>{new Date(chartEvidence.analysis.at).toISOString().replace("T"," ").slice(0,16)} UTC · {chartEvidence.analysis.count} {words(ru,"закрытых свечей","closed bars")}</small>
          {initialChartQuestion&&chartStructure?<p>{chartStructure.answer}</p>:null}
          {initialChartQuestion&&chartMomentum?<p>{chartMomentum.answer}</p>:null}
          <div className="vc-ai-chart-evidence__questions" aria-label={words(ru,"Вопросы по графику","Chart follow-up questions")}>
            {[
              [words(ru,"Тренд / EMA","Trend / EMA"),"EMA тренд"],
              [words(ru,"RSI / ATR","RSI / ATR"),"RSI ATR"],
              [words(ru,"Уровни","Levels"),"поддержка сопротивление"],
              ["Fibonacci","Fibonacci"],
              [words(ru,"Источники","Sources"),"источники"],
            ].map(([label,prompt])=>
              <button key={prompt} type="button" onClick={()=>{
                setQuestion(chartEvidence.symbol+" · "+prompt);setInput("");
              }}>{label}</button>)}
          </div>
          <button type="button" className="vc-ai-chart-evidence__core"
            onClick={()=>{
              setChartContextOpen(false);
              if(initialChartEvidence)setQuestion(ru
                ?"Что VETO Core говорит по "+initialChartEvidence.symbol+"?"
                :"What is VETO Core reporting for "+initialChartEvidence.symbol+"?");
              setInput("");
            }}>
            {words(ru,"Отдельно проверить VETO Core","Separately check original VETO Core")}<ArrowRight size={15}/>
          </button>
          <div className="vc-ai-chart-evidence__caution">{words(ru,
            "Это отдельный технический анализ свечей, а не публикация оригинального VETO Core или сигнал на сделку.",
            "This is separate candle research, not an original VETO Core publication or trade signal.")}</div>
        </section>:chartQuestionActive?<div className="vc-ai-chart-expired" role="status">{words(ru,
          "Переданный анализ графика устарел. Открой Chart и обнови подтверждённые свечи.",
          "The chart research snapshot expired. Open Chart and refresh verified candles.")}
          {onOpenChart&&symbol?<button type="button" className="vc-ai-chart-expired__refresh"
            onClick={()=>onOpenChart(symbol)}>
            {words(ru,"Обновить график · ","Refresh chart · ")}{symbol}<ArrowRight size={15}/>
          </button>:null}</div>:null}
        <div className="vc-ai-user">{question}</div><div className="vc-ai-message"><b>{chartQuestionActive?"VETO AI / CHART":intent.kind==="NEEDS_ASSET"?"VETO AI / ASSET NEEDED":symbol?"VETO AI / CORE":"VETO AI / WORLD"}</b><p className="vc-ai-answer-text">{intent.kind==="NEEDS_ASSET"?
          words(ru,"Уточни актив: BTC, ETH, SOL или другой поддерживаемый. Без указанного актива VETO не подменяет рыночный вопрос случайными мировыми событиями и не выбирает BTC как прогноз.",
            "Specify an asset such as BTC, ETH or SOL. VETO will not substitute unrelated world events or invent a BTC market forecast.")
          :symbol?engineReply:result?.answer}</p>
        {intent.kind==="WORLD"&&result?.evidence.map(item=><a key={item.id} href={item.sourceUrl}
          target="_blank" rel="noopener noreferrer">{item.source} · {item.title.slice(0,80)} <ExternalLink size={13}/></a>)}
        {symbol&&!chartQuestionActive?<button type="button" className="vc-ai-recheck" disabled={engine.busy}
          onClick={()=>setEngineRevision(x=>x+1)} aria-label={words(ru,"Проверить состояние VETO сейчас","Recheck VETO status now")}>
          {engine.busy?words(ru,"Проверяем…","Checking…"):words(ru,"Проверить ещё раз","Recheck now")}
        </button>:null}</div></> : null}
      {intent.kind==="WORLD" && !chartQuestionActive && Boolean(question) && !ready && !refreshing ? <p className="vc-under-note"><Info size={14}/>{words(ru, "Нет подтверждённых загрузок публичных источников.", "No public feeds have confirmed loading.")}</p> : null}
      {question?<div className="vc-ai-session-tools">
        <span>{words(ru,"Вопросы по проверяемым источникам","Source-grounded questions")}</span>
        <button type="button" onClick={()=>{
          setInput("");setQuestion("");setChartContextOpen(false);
        }} aria-label={words(ru,"Начать новый вопрос","Start a new question")}>
          <RotateCcw size={15}/>{words(ru,"Новый вопрос","New question")}
        </button>
      </div>:null}
      <div className="vc-ai-suggestions">
        {[words(ru,"Что VETO говорит по BTC?","What is VETO saying about BTC?"), words(ru,"Работает ли движок VETO?","Is VETO Engine operating?"), words(ru, "Какие события сейчас?", "Latest world events?"), words(ru, "Какие источники?", "Which sources?")].map(q =>
          <button key={q} type="button" onClick={() => { setChartContextOpen(false);setQuestion(q);setInput(""); if(q===question)setEngineRevision(x=>x+1); }}>{q}</button>)}
      </div>
      <form className="vc-ai-form" onSubmit={e => { e.preventDefault(); if (input.trim()) {
        const next=input.trim().slice(0,300);
        const keepChart=Boolean(chartContextOpen&&initialChartEvidence&&
          isChartEvidenceQuestion(next,initialChartEvidence.symbol));
        setChartContextOpen(keepChart);
        setQuestion(next);
        if(next===question&&!keepChart)setEngineRevision(x=>x+1);
        setInput("");
      } }}>
        <Search size={18}/><input value={input} maxLength={300} enterKeyHint="send" autoComplete="off" onChange={e => setInput(e.target.value)} aria-label={words(ru, "Вопрос VETO", "Ask VETO")}
          placeholder={words(ru, "VETO, BTC, риски или события…", "VETO, BTC, risk or world events…")}/>
        <button type="submit" disabled={!input.trim()} aria-label={words(ru, "Отправить", "Send")}><ArrowRight size={19}/></button>
      </form>
    </Card>
  </>;
}
