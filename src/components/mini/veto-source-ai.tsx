/** Lazy, public VETO Eye source explanations for Telegram (no trading or user identity). */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ArrowRight, BrainCircuit, ExternalLink, Info, Search } from "lucide-react";
import { useWorldEvents } from "@/components/world/use-world-events";
import { answerWorldQuestion } from "@/domain/veto-world-explainer";
import { getVetoEngineReadOnly } from "./veto-engine-readonly.functions";
import { explainEngineReadOnly,type EngineReadOnlyPacket } from "@/domain/veto-engine-readonly";
import { PRODUCTION_DECISION_SYMBOLS } from "@/domain/instrument-identity";

const words=(ru:boolean,rus:string,eng:string)=>ru?rus:eng;
const engineSymbol=(question:string):string|null=>{
 const upper=question.toUpperCase();
 const match=PRODUCTION_DECISION_SYMBOLS.find(s=>new RegExp("(^|[^A-Z0-9])"+s+"([^A-Z0-9]|$)").test(upper));
 return match??(/\b(?:VETO|CORE|ENGINE|ADMISSION|REGIME|MULTIMODEL)\b|движок|торгов|рынок|сигнал|модел|решени/i.test(question)?"BTC":null);
};
function SectionHeading({kicker,title,body}:{kicker:string;title:string;body?:string}){
  return <header className="vc-section-heading">
    <span className="vc-eyebrow">{kicker}</span><h2>{title}</h2>{body?<p>{body}</p>:null}
  </header>;
}
function Card({children,className=""}:{children:ReactNode;className?:string}){
  return <section className={"vc-card "+className}>{children}</section>;
}

export function SourceAI({ ru }: { ru: boolean }) {
  const [input, setInput] = useState("");
  const [question, setQuestion] = useState("");
  const { events, feeds, refreshing } = useWorldEvents();
  const [engine,setEngine]=useState<{key:string;packet:EngineReadOnlyPacket|null;busy:boolean}>({
    key:"",packet:null,busy:false,
  });
  const symbol=useMemo(()=>engineSymbol(question),[question]);
  useEffect(()=>{
    if(!symbol)return;
    const key=question+"/"+symbol;
    let cancelled=false;
    setEngine({key,packet:null,busy:true});
    void getVetoEngineReadOnly({data:{symbol}})
      .then(packet=>{if(!cancelled)setEngine({key,packet,busy:false});})
      .catch(()=>{if(!cancelled)setEngine({key,packet:null,busy:false});});
    return ()=>{cancelled=true;};
  },[question,symbol]);
  const ready = feeds.some(f => f.state === "ready");
  const result=useMemo(()=>question&&!symbol?answerWorldQuestion(question,events,feeds,ru,Date.now()):null,
    [question,symbol,events,feeds,ru]);
  const engineKey=question+"/"+symbol;
  const engineReply=symbol?engine.key===engineKey&&engine.packet?
    explainEngineReadOnly(engine.packet,ru):
    engine.key===engineKey&&engine.busy?
      words(ru,"Проверяем публичную проекцию оригинального VETO…","Checking original VETO public read model…"):
      words(ru,"Публичный контур движка недоступен. Это не торговый сигнал.","Engine public read model unavailable. No trading signal."):null;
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
      {question ? <><div className="vc-ai-user">{question}</div><div className="vc-ai-message"><b>VETO AI</b><p className="vc-ai-answer-text">{symbol?engineReply:result?.answer}</p>
        {!symbol&&result?.evidence.map(item=><a key={item.id} href={item.sourceUrl}
          target="_blank" rel="noopener noreferrer">{item.source} · {item.title.slice(0,80)} <ExternalLink size={13}/></a>)}</div></> : null}
      {!ready && !refreshing ? <p className="vc-under-note"><Info size={14}/>{words(ru, "Нет подтверждённых загрузок публичных источников.", "No public feeds have confirmed loading.")}</p> : null}
      <div className="vc-ai-suggestions">
        {[words(ru,"Что VETO говорит по BTC?","What is VETO saying about BTC?"), words(ru,"Работает ли движок VETO?","Is VETO Engine operating?"), words(ru, "Какие события сейчас?", "Latest world events?"), words(ru, "Какие источники?", "Which sources?")].map(q =>
          <button key={q} type="button" onClick={() => { setQuestion(q); setInput(""); }}>{q}</button>)}
      </div>
      <form className="vc-ai-form" onSubmit={e => { e.preventDefault(); if (input.trim()) { setQuestion(input.trim().slice(0, 300)); setInput(""); } }}>
        <Search size={18}/><input value={input} maxLength={300} onChange={e => setInput(e.target.value)} aria-label={words(ru, "Вопрос VETO", "Ask VETO")}
          placeholder={words(ru, "VETO, BTC, риски или события…", "VETO, BTC, risk or world events…")}/>
        <button type="submit" disabled={!input.trim()} aria-label={words(ru, "Отправить", "Send")}><ArrowRight size={19}/></button>
      </form>
    </Card>
  </>;
}
