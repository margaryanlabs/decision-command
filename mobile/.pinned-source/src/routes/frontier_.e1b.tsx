import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowLeft, ArrowRight, ArrowUpRight, BookOpen, CircleAlert, Database, FlaskConical, GitBranch, MoveUpRight, ShieldCheck, Waves } from "lucide-react";
import { PublicNav } from "@/components/public/public-nav";
import { useI18n } from "@/lib/i18n";
import "../frontier-research.css";

export const Route = createFileRoute("/frontier_/e1b")({
  head: () => ({
    meta: [
      { title: "E1B — Conditional Liquidity Recovery | Financial Frontier" },
      { name: "description", content: "A public research notebook on full-depth L2 reconstruction, competing risks, censoring, and the limits of forecasting liquidity crises. No unverified results." },
      { property: "og:title", content: "Financial Frontier E1B — Inside Market Fragility" },
    ],
  }),
  component: FrontierE1B,
});

type Outcome = "recover" | "adverse" | "unknown";
const OUTCOMES: Outcome[] = ["recover", "adverse", "unknown"];
const PR = "https://github.com/margaryanlabs/decision-command/pull/453";
const SOURCES = [
  { year: "2007", title: "Measuring the resiliency of an electronic limit order book", journal: "Journal of Financial Markets", url: "https://www.sciencedirect.com/science/article/pii/S1386418106000528" },
  { year: "2015", title: "Resiliency of the limit order book", journal: "Journal of Economic Dynamics & Control", url: "https://www.sciencedirect.com/science/article/pii/S0165188915001797" },
  { year: "2024", title: "The short-term predictability of returns in order book markets", journal: "International Journal of Forecasting", url: "https://doi.org/10.1016/j.ijforecast.2024.02.001" },
];

function ScienceSchematic({ label }: { label: string }) {
  return <div className="frontier-e1b-figure" role="img" aria-label={label}>
    <div className="frontier-e1b-figure__top"><span>CONCEPTUAL SCHEMATIC / NOT MARKET DATA</span><span>EVENT → ENDPOINT</span></div>
    <svg viewBox="0 0 980 340" preserveAspectRatio="xMidYMid meet" focusable="false" aria-hidden="true">
      <defs><linearGradient id="e1b-red" x1="0" x2="1"><stop stopColor="#f36e5b" stopOpacity=".15"/><stop offset="1" stopColor="#f36e5b" stopOpacity=".85"/></linearGradient></defs>
      {[78,138,198,258].map(y=><path key={y} d={"M52 "+y+" H936"} stroke="#ffffff" strokeOpacity=".09" strokeDasharray="3 9" />)}
      <path d="M52 24 V309 M53 308 H937" stroke="#ffffff" strokeOpacity=".15"/>
      <path d="M52 100 C159 100 192 101 259 104 S338 225 394 240 S473 240 528 236" stroke="#f36e5b" strokeWidth="3.5" fill="none"/>
      <path d="M528 236 C647 236 680 104 843 95" stroke="#dadde5" strokeWidth="3.5" fill="none"/>
      <path d="M528 236 C678 243 729 284 842 287" stroke="url(#e1b-red)" strokeWidth="3" strokeDasharray="8 8" fill="none"/>
      <path d="M528 236 C634 238 715 224 842 214" stroke="#b9a8a5" strokeWidth="1.3" strokeDasharray="4 11" fill="none" opacity=".8"/>
      <circle cx="528" cy="236" r="9" fill="#f36e5b"/><circle cx="528" cy="236" r="20" stroke="#f36e5b" strokeOpacity=".3" fill="none"/>
      <circle cx="843" cy="95" r="5" fill="#dadee8"/><circle cx="842" cy="287" r="5" fill="#f36e5b"/>
      <text x="55" y="45" fontSize="11" fill="#9299a6" letterSpacing="2">DEPTH / RELATIVE UNITS</text>
      <text x="300" y="291" fontSize="12" fill="#f36e5b" letterSpacing="1">DEPLETION</text>
      <text x="720" y="69" fontSize="12" fill="#edeef0" letterSpacing="1">RECOVERY</text>
      <text x="709" y="317" fontSize="12" fill="#f36e5b" letterSpacing="1">ADVERSE / CENSORED</text>
    </svg>
    <p>{label}</p>
  </div>;
}

function FrontierE1B() {
  const {locale}=useI18n(), ru=locale==="ru";
  const [outcome,setOutcome]=useState<Outcome>("recover");
  const descriptions:Record<Outcome,{en:string;ru:string;note:string}>={
    recover:{en:"Displayed depth returns toward its frozen pre-event reference before a price-stress endpoint is observed.",ru:"Отображаемая глубина возвращается к зафиксированной до события базе раньше наблюдаемого ценового стресса.",note:"OBSERVATIONAL / NOT CAUSAL"},
    adverse:{en:"An adverse mid-price displacement crosses the registered threshold before measured depth recovery.",ru:"Неблагоприятное смещение средней цены пересекает заданный порог раньше восстановления глубины.",note:"COMPETING ENDPOINT / NOT A TRADE"},
    unknown:{en:"The window closes, an exchange packet is missing, or recovery and stress first appear in one sample. No event order is invented.",ru:"Истёк горизонт, потерян пакет биржи или два исхода впервые появились в одном снимке. Порядок событий не выдумывается.",note:"RIGHT-CENSOR / AMBIGUITY"},
  };
  return <main className="frontier-root frontier-e1b">
    <PublicNav/>
    <div className="frontier-wrap">
      <nav className="frontier-e1b-breadcrumb" aria-label="Breadcrumb"><Link to="/frontier"><ArrowLeft size={16}/>{ru?"Все исследования":"All research"}</Link><span>/</span><span>E1B</span></nav>
      <header className="frontier-e1b-hero">
        <div className="frontier-e1b-hero__left"><div className="frontier-micro">MARGARYAN LABS / FINANCIAL FRONTIER / PROJECT ZERO</div>
          <h1>{ru?"Когда рынок перестаёт восстанавливаться?":"When does the market stop recovering?"}</h1>
          <p>{ru?"Мы исследуем не следующую свечу. Мы пытаемся понять, содержит ли прошлое восстановление ликвидности дополнительную информацию о будущем стрессе — после учёта известных факторов.":"We are not predicting the next candle. We test whether past liquidity recovery contains incremental information about future stress after known controls."}</p>
          <div className="frontier-e1b-hero__pills"><span>E1B / MATHEMATICAL PROTOCOL</span><span className="frontier-e1b-status">NO HISTORICAL L2 RESULT</span></div>
        </div>
        <div className="frontier-e1b-hero__right"><strong>01</strong><small>{ru?"Наша первая фундаментальная граница":"Our first fundamental research boundary"}</small><Waves size={35}/></div>
      </header>

      <div className="frontier-e1b-note"><CircleAlert size={18}/><p>{ru?"НАУЧНЫЙ СТАТУС: гипотеза E1B не подтверждена. Реальных исторических полноформатных L2-последовательностей для этого эксперимента мы ещё не проверили. 11 синтетических тестов проверяют только корректность прототипа, а не способность предсказывать рынок.":"SCIENTIFIC STATUS: E1B remains unverified. No historical full-depth L2 sequence has been empirically tested for this hypothesis. Eleven synthetic invariant tests examine software behavior, not market predictability."}</p></div>

      <section className="frontier-e1b-chapter">
        <div className="frontier-e1b-chapter__heading"><span>01 / THE QUESTION</span><h2>{ru?"Два одинаковых рынка. Две разные реакции.":"Two identical-looking markets. Two different responses."}</h2></div>
        <div className="frontier-e1b-text"><p>{ru?"Предположим, что цена, спред и показанная глубина стакана у двух рынков почти одинаковы. Но в одном случае ликвидность после крупных сделок быстро возвращается, а в другом — долго не восстанавливается. Можно ли это различие измерить ДО следующего критического события?":"Imagine two markets with comparable price, spread and displayed depth. One restores liquidity after large trades, while the other remains depleted. Can that difference be measured BEFORE the next critical event?"}</p><p>{ru?"Работы прошлых десятилетий уже исследовали устойчивость стакана. Мы не объявляем скорость восстановления новым открытием. Проверяем, имеет ли её история ДОПОЛНИТЕЛЬНУЮ прогностическую ценность сверх известных переменных.":"Previous decades already studied book resiliency. Recovery speed itself is not our discovery. The falsifiable question is whether its completed history improves risk information beyond established features."}</p></div>
        <ScienceSchematic label={ru?"Иллюстрация механизма. Линии схематичны, реальные рыночные данные здесь не изображены.":"Concept illustration only. Paths are schematic, not derived from actual market observations."}/>
      </section>

      <section className="frontier-e1b-chapter">
        <div className="frontier-e1b-chapter__heading"><span>02 / COMPETING OUTCOMES</span><h2>{ru?"Мы не предполагаем заранее, что рынок восстановится.":"We do not assume the book must recover."}</h2></div>
        <div className="frontier-e1b-outcomes" role="group" aria-label="Research event outcome">
          {OUTCOMES.map(k=><button type="button" aria-pressed={outcome===k} className={outcome===k?"is-active":""} key={k} onClick={()=>setOutcome(k)}><span>{k==="recover"?"01":k==="adverse"?"02":"03"}</span><strong>{k==="recover"?(ru?"ВОССТАНОВЛЕНИЕ":"RECOVERY"):k==="adverse"?(ru?"ЦЕНОВОЙ СТРЕСС":"ADVERSE MOVE"):(ru?"НЕИЗВЕСТНЫЙ ИСХОД":"UNKNOWN / CENSORED")}</strong><ArrowRight size={16}/></button>)}
        </div>
        <div className="frontier-e1b-explanation" aria-live="polite"><span>{descriptions[outcome].note}</span><p>{ru?descriptions[outcome].ru:descriptions[outcome].en}</p></div>
      </section>

      <section className="frontier-e1b-chapter">
        <div className="frontier-e1b-chapter__heading"><span>03 / MATHEMATICAL CONTRACT</span><h2>{ru?"Каждая цифра должна знать своё время.":"Every observation must know its time."}</h2></div>
        <div className="frontier-e1b-method-grid">
          {[{n:"01",icon:Database,en:"Validate the original L2 stream",ru:"Проверить оригинальный L2-поток",a:ru?"Snapshot + непрерывная последовательность delta, без потерь пакетов.":"Snapshot + uninterrupted delta sequence; no missing packets."},
            {n:"02",icon:FlaskConical,en:"Fix the event anchor and baseline",ru:"Зафиксировать точку события и базу",a:ru?"Порог вычисляется только по предыдущим наблюдениям.":"Thresholds use past observations only."},
            {n:"03",icon:GitBranch,en:"Separate recovery and competing stress",ru:"Разделить восстановление и ценовой стресс",a:ru?"Незавершённый эпизод нельзя превратить в успешное восстановление.":"An unfinished event cannot be counted as a successful recovery."},
            {n:"04",icon:ShieldCheck,en:"Attempt to reject the hypothesis",ru:"Попытаться опровергнуть гипотезу",a:ru?"Сравнить с простыми и сильными моделями на независимых периодах.":"Compare against simple and strong baselines on independent holdouts."}].map(item=><article key={item.n}><div className="frontier-e1b-method-grid__top"><span>{item.n}</span><item.icon size={19}/></div><h3>{ru?item.ru:item.en}</h3><p>{item.a}</p></article>)}
        </div>
      </section>

      <section className="frontier-e1b-chapter">
        <div className="frontier-e1b-chapter__heading"><span>04 / WHAT ACTUALLY EXISTS</span><h2>{ru?"Технология готовится. Доказательства ещё нет.":"Technology is being prepared. Evidence has not arrived."}</h2></div>
        <div className="frontier-e1b-truth-grid"><div><span>01 / SOFTWARE</span><strong>{ru?"Прототип есть":"Prototype exists"}</strong><p>{ru?"Строгая последовательность обновлений, фиксация базы, раздельные исходы, защита от утечек.":"Strict update sequencing, frozen baselines, separate endpoints and point-in-time controls."}</p></div><div><span>02 / TESTS</span><strong>11 SYNTHETIC</strong><p>{ru?"Успешные локальные программные тесты — не научная статистика.":"Locally passing software invariants are not financial evidence."}</p></div><div><span>03 / HISTORICAL EVIDENCE</span><strong>{ru?"Ещё отсутствует":"Not yet available"}</strong><p>{ru?"Основной сборщик VETO хранит агрегированные усечённые снимки, а не полную историческую последовательность событий.":"The audited VETO collector stores truncated, coalesced snapshots instead of a complete historical event sequence."}</p></div></div>
        <a className="frontier-e1b-repository" href={PR} target="_blank" rel="noopener noreferrer"><span><GitBranch size={22}/><span><strong>E1B SCIENTIFIC PROTOCOL / DRAFT PR #453</strong><small>{ru?"Оригинальный код, тесты и критерии опровержения":"Review source, tests and falsification criteria"}</small></span></span><ArrowUpRight size={20}/></a>
      </section>

      <section className="frontier-e1b-chapter">
        <div className="frontier-e1b-chapter__heading"><span>05 / PRIOR ART</span><h2>{ru?"Наука начинается с признания того, что уже известно.":"Science begins by acknowledging what is already known."}</h2></div>
        <div className="frontier-e1b-sources">{SOURCES.map(p=><a key={p.url} href={p.url} target="_blank" rel="noopener noreferrer"><span>{p.year}</span><div><strong>{p.title}</strong><small>{p.journal}</small></div><MoveUpRight size={19}/></a>)}</div>
      </section>
      <section className="frontier-e1b-end"><BookOpen size={29}/><h2>{ru?"Наша цель — найти границы знания, а не симулировать открытие.":"Our goal is to find the boundaries of knowledge—not to simulate a discovery."}</h2><Link to="/frontier">{ru?"Вернуться в научный журнал":"Return to the research journal"}<ArrowRight size={19}/></Link></section>
    </div>
  </main>;
}
