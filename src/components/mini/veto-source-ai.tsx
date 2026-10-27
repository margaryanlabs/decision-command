/** Lazy, public VETO Eye source explanations for Telegram (no trading or user identity). */
import { useMemo, useState, type ReactNode } from "react";
import { ArrowRight, BrainCircuit, ExternalLink, Info, Search } from "lucide-react";
import { useWorldEvents } from "@/components/world/use-world-events";
import { answerWorldQuestion } from "@/domain/veto-world-explainer";

const words=(ru:boolean,rus:string,eng:string)=>ru?rus:eng;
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
  const ready = feeds.some(f => f.state === "ready");
  const result = useMemo(
    () => question ? answerWorldQuestion(question, events, feeds, ru, Date.now()) : null,
    [question, events, feeds, ru],
  );
  return <>
    <SectionHeading kicker="VETO / AI" title={words(ru, "Спроси VETO", "Ask VETO")}
      body={words(ru, "Это отдельный помощник по публичным наблюдениям NASA/USGS. Основной VETO Decision Engine к этому чату не подключён, его серверное состояние здесь не подтверждается.", "This is a public NASA/USGS source assistant. The original VETO Decision Engine is not connected to this chat; its server status is not verified here.")}/>
    <Card className="vc-ai-card">
      <div className="vc-ai-avatar"><BrainCircuit size={22}/></div>
      <div className="vc-ai-message"><b>VETO AI / SOURCE MODE</b>
        <p>{words(ru, "Я работаю с проверяемыми сведениями VETO Eye. Что ты хочешь узнать о наблюдаемых событиях?", "I use verifiable VETO Eye observations. What would you like to know about world events?")}</p>
      </div>
      {question ? <><div className="vc-ai-user">{question}</div><div className="vc-ai-message"><b>VETO AI</b><p className="vc-ai-answer-text">{result?.answer}</p>
        {result?.evidence.map(item=><a key={item.id} href={item.sourceUrl}
          target="_blank" rel="noopener noreferrer">{item.source} · {item.title.slice(0,80)} <ExternalLink size={13}/></a>)}</div></> : null}
      {!ready && !refreshing ? <p className="vc-under-note"><Info size={14}/>{words(ru, "Нет подтверждённых загрузок публичных источников.", "No public feeds have confirmed loading.")}</p> : null}
      <div className="vc-ai-suggestions">
        {[words(ru, "Какие события сейчас?", "Latest world events?"), words(ru, "Почему это важно?", "Why could this matter?"), words(ru, "Какие источники?", "Which sources?")].map(q =>
          <button key={q} type="button" onClick={() => { setQuestion(q); setInput(""); }}>{q}</button>)}
      </div>
      <form className="vc-ai-form" onSubmit={e => { e.preventDefault(); if (input.trim()) { setQuestion(input.trim().slice(0, 300)); setInput(""); } }}>
        <Search size={18}/><input value={input} maxLength={300} onChange={e => setInput(e.target.value)} aria-label={words(ru, "Вопрос VETO", "Ask VETO")}
          placeholder={words(ru, "Спроси об источниках и событиях...", "Ask about sources and events...")}/>
        <button type="submit" disabled={!input.trim()} aria-label={words(ru, "Отправить", "Send")}><ArrowRight size={19}/></button>
      </form>
    </Card>
  </>;
}
