/** Lazy, public VETO Eye source explanations for Telegram (no trading or user identity). */
import { useMemo, useState, type ReactNode } from "react";
import { ArrowRight, BrainCircuit, ExternalLink, Info, Search } from "lucide-react";
import { useWorldEvents, eventMarketResearchLens } from "@/components/world/use-world-events";

const words=(ru:boolean,rus:string,eng:string)=>ru?rus:eng;
function observedTime(time:number|null,ru:boolean){
  if(!time||!Number.isFinite(time))return words(ru,"Неизвестно","Unknown");
  return new Date(time).toLocaleString(ru?"ru-RU":"en-US",
    {day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"});
}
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
  const latest = events[0] ?? null;
  const result = useMemo(() => {
    if (!question) return null;
    const lower = question.toLowerCase();
    if (/btc|eth|sol|buy|sell|long|short|куп|прод|вход|прибыл|профит|торгов|сигнал/i.test(lower)) {
      return words(ru,
        "Telegram-версия не выпускает торговые рекомендации. Я могу объяснить источники и мировые наблюдения VETO Eye.",
        "Telegram edition does not issue trade recommendations. I can explain VETO Eye's sources and world observations.");
    }
    if (!ready) return words(ru, "Официальные источники сейчас недоступны. Я не буду придумывать события.", "Official feeds are unavailable, so I will not fabricate observations.");
    if (!latest) return words(ru, "В источниках нет событий за выбранное окно. Это не прогноз спокойного рынка.", "No recent events were returned. This is not a forecast of calm markets.");
    if (/риск|risk|зачем|почему|влиян|impact|знач/i.test(lower)) {
      return words(ru, "Исследовательская гипотеза, не установленная причина: ", "Research context, not established causation: ") +
        eventMarketResearchLens(latest.category, ru) +
        words(ru, ". Актуальное наблюдение: ", ". Latest observation: ") + latest.title +
        ". " + latest.source + ", " + observedTime(latest.observedAt, ru) + ".";
    }
    if (/источ|source|провер|verify/i.test(lower)) {
      return words(ru, "VETO Eye использует официальные NASA EONET и USGS. Последняя доступная запись: ", "VETO Eye uses official NASA EONET and USGS feeds. Latest record: ") +
        latest.title + ". " + latest.source + ", " + observedTime(latest.observedAt, ru) + ".";
    }
    return words(ru, "Из проверенного публичного источника: ", "From verified public source: ") +
      latest.title + ". " + latest.source + ", " + observedTime(latest.observedAt, ru) +
      words(ru, ". Это краткая справка по данным, а не ответ большой языковой модели.", ". This is a source-bound explanation, not a language-model completion.");
  }, [question, ready, latest, ru]);
  return <>
    <SectionHeading kicker="VETO / AI" title={words(ru, "Спроси VETO", "Ask VETO")}
      body={words(ru, "В Telegram доступна ограниченная, основанная на источниках система объяснений. Полный оригинальный VETO AI работает в веб-версии.", "Telegram offers bounded, source-based explanations. The original full VETO AI is available on the web edition.")}/>
    <Card className="vc-ai-card">
      <div className="vc-ai-avatar"><BrainCircuit size={22}/></div>
      <div className="vc-ai-message"><b>VETO AI / SOURCE MODE</b>
        <p>{words(ru, "Я работаю с проверяемыми сведениями VETO Eye. Что ты хочешь узнать о наблюдаемых событиях?", "I use verifiable VETO Eye observations. What would you like to know about world events?")}</p>
      </div>
      {question ? <><div className="vc-ai-user">{question}</div><div className="vc-ai-message"><b>VETO AI</b><p>{result}</p>
        {ready && latest ? <a href={latest.sourceUrl} target="_blank" rel="noopener noreferrer">{latest.source} <ExternalLink size={13}/></a> : null}</div></> : null}
      {!ready && !refreshing ? <p className="vc-under-note"><Info size={14}/>{words(ru, "Оба источника недоступны.", "Both sources are unavailable.")}</p> : null}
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
