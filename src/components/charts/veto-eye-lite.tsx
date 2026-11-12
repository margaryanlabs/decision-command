import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, BrainCircuit, ChartCandlestick, Globe2, Link2, Radar, ShieldCheck, Sparkles } from "lucide-react";
import { VetoWorldEye } from "@/components/world/veto-world-eye";
import "@/components/world/veto-world-eye.css";
import "./veto-eye-lite.css";

/**
 * Charts-only, read-only VETO Eye Lite. Reuses the existing audited public globe
 * and official NASA/USGS/Fed/EU feeds without the institutional session,
 * Intelligence Postgres, service keys, paper controls or trade authority.
 */
export function VetoEyeLitePage() {
  const [ru, setRu] = useState(true);
  useEffect(() => { setRu(navigator.language.toLowerCase().startsWith("ru")); }, []);
  return (
    <div className="veto-client-shell vel-shell" data-veto-eye-lite="true">
      <a className="vel-skip" href="#veto-eye-lite-main">{ru ? "Перейти к карте" : "Skip to world map"}</a>
      <header className="vel-top">
        <Link to="/" className="vel-wordmark" aria-label="VETO Intelligence home">
          <img src="/veto-mark.svg" alt="" width={35} height={35}/>
          <span><strong>VETO</strong><small>INTELLIGENCE</small></span>
        </Link>
        <nav className="vel-nav" aria-label={ru ? "Разделы VETO" : "VETO sections"}>
          <Link to="/veto-charts" className="vel-nav-item"><ChartCandlestick size={16} aria-hidden="true"/> Charts</Link>
          <Link to="/eye-lite" className="vel-nav-item vel-nav-item--active" aria-current="page"><Globe2 size={16} aria-hidden="true"/> Eye Lite</Link>
        </nav>
        <div className="vel-top-actions">
          <button type="button" className="vel-language" onClick={() => setRu(value => !value)} aria-label={ru ? "Switch to English" : "Переключить на русский"}>{ru ? "RU" : "EN"}</button>
          <Link to="/account" className="vel-account">{ru ? "Кабинет" : "Account"} <ArrowRight size={14} aria-hidden="true"/></Link>
        </div>
      </header>
      <main id="veto-eye-lite-main" className="vel-main">
        <div className="vel-intro">
          <div className="vel-copy">
            <div className="vel-kicker"><span className="vel-kicker-dot" aria-hidden="true"/> VETO EYE LITE <span className="vel-kicker-separator">/</span> GLOBAL CONTEXT</div>
            <h1>{ru ? "Мир влияет на рынок." : "The world moves markets."}<span>{ru ? " Узнай, почему." : " Understand why."}</span></h1>
            <p>{ru
              ? "Вращайте Землю, выбирайте проверенные события и исследуйте возможные рыночные последствия. Источники видны, предположения отделены от фактов."
              : "Explore Earth, inspect sourced events and research their possible market relevance. Original sources stay visible; hypotheses never masquerade as facts."}</p>
          </div>
          <div className="vel-intro-rail">
            <span className="vel-readonly"><ShieldCheck size={15} aria-hidden="true"/> {ru ? "ОТКРЫТЫЕ ИСТОЧНИКИ" : "PUBLIC SOURCES"}</span>
            <Link to="/veto-charts" className="vel-go-charts"><ArrowLeft size={15} aria-hidden="true"/> {ru ? "К графикам" : "Back to Charts"}</Link>
          </div>
        </div>
        <div className="vel-world-frame">
          <div className="vel-world-caption">
            <span><Radar size={15} aria-hidden="true"/> {ru ? "ОБЗОР ГЛОБАЛЬНЫХ СОБЫТИЙ" : "GLOBAL EVENT OBSERVATORY"}</span>
            <span className="vel-source-hint"><span aria-hidden="true"/> {ru ? "Только подтверждённые публикации" : "Only source-verified publications"}</span>
          </div>
          <VetoWorldEye ru={ru} symbol="BTC" decisionCurrent={false} decisionLabel="" publicMode/>
        </div>
        <section className="vel-method" aria-label={ru ? "Как VETO связывает данные" : "How VETO connects evidence"}>
          <div className="vel-method-heading">
            <div><span className="vel-kicker">EVIDENCE BEFORE NARRATIVE</span><h2>{ru ? "От события — к пониманию." : "From event to understanding."}</h2></div>
            <p>{ru ? "Линии на карте — ориентиры, а не доказанные потоки капитала. Проверка возможного влияния происходит отдельно." : "Geographic markers are reference points, not evidence of capital flows. Market impact needs independent verification."}</p>
          </div>
          <div className="vel-method-row">
            <div className="vel-step"><ShieldCheck size={20} aria-hidden="true"/><div><strong>01 / {ru ? "Источник" : "Source"}</strong><span>{ru ? "Проверяем дату, происхождение и ссылку" : "Verify publication time, provenance and URL"}</span></div></div>
            <Link2 size={19} aria-hidden="true" className="vel-step-arrow"/>
            <div className="vel-step"><Radar size={20} aria-hidden="true"/><div><strong>02 / {ru ? "Событие" : "Event"}</strong><span>{ru ? "Отделяем наблюдение от предположения" : "Separate observations from interpretations"}</span></div></div>
            <Link2 size={19} aria-hidden="true" className="vel-step-arrow"/>
            <div className="vel-step"><BrainCircuit size={20} aria-hidden="true"/><div><strong>03 / {ru ? "Рыночный контекст" : "Market context"}</strong><span>{ru ? "Проверяем реакцию и альтернативные причины" : "Test reactions and alternative explanations"}</span></div></div>
          </div>
          <div className="vel-bottom-cta"><span><Sparkles size={15} aria-hidden="true"/> {ru ? "Результат события не равен торговому сигналу." : "An event does not constitute a trade signal."}</span><Link to="/veto-charts">{ru ? "Исследовать в Charts" : "Explore in Charts"} <ArrowRight size={16} aria-hidden="true"/></Link></div>
        </section>
      </main>
      <footer className="vel-footer"><span>VETO INTELLIGENCE / EYE LITE</span><span>{ru ? "Источники NASA EONET · USGS · Federal Reserve · European Commission" : "Sources: NASA EONET · USGS · Federal Reserve · European Commission"}</span></footer>
    </div>
  );
}
