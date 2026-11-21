import { VetoProductArt } from "@/components/charts/veto-product-art";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import {useI18n} from "@/lib/i18n";
import { ArrowLeft, ArrowUpRight, ChartCandlestick, Globe2, ShieldCheck } from "lucide-react";
import { useVetoEyeLiveContext, VetoEyeContextBoard } from "./veto-eye-lite-context";
import { useEyeLiteMarketReport,VetoEyeMarketBar } from "./veto-eye-market-lens";
import type { EyeMarketSymbol } from "@/domain/eye-lite-market";
import { VetoEyeTraderBrief } from "./veto-eye-trader-brief";
import "./veto-eye-lite-context.css";
import "@/components/world/veto-world-eye.css";
import "./veto-eye-lite.css";
import "./veto-eye-v5.css";
import "./veto-eye-v6.css";
import "./veto-eye-market-directory.css";
import "./veto-eye-carbon.css";
import "./veto-eye-v161-neutral.css";

const VetoWorldEye = lazy(() => import("@/components/world/veto-world-eye").then(module => ({ default: module.VetoWorldEye })));

/** A read-only Charts product room, not the institutional Intelligence terminal. */
export function VetoEyeLitePage() {
  const {locale,setLocale}=useI18n();
  const ru=locale==="ru";
  const [selectedNewsId,setSelectedNewsId]=useState("");
  const [showMap, setShowMap] = useState(false);
  const map = useRef<HTMLElement>(null);
  useEffect(() => {
    if (showMap || !map.current) return;
    if (typeof IntersectionObserver === "undefined") {
      setShowMap(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      setShowMap(true);
      observer.disconnect();
    }, { rootMargin: "240px" });
    observer.observe(map.current);
    return () => observer.disconnect();
  }, [showMap]);
  const [selectedMarket,setSelectedMarket]=useState<EyeMarketSymbol>("BTC");
  const {report:marketReport,state:marketState,reload:reloadMarket}=useEyeLiteMarketReport(selectedMarket);
  const {data:liveContext,state:liveState,reload}=useVetoEyeLiveContext();
  const toggleLanguage=()=>setLocale(ru?"en":"ru");
  const inspectNews=(id:string)=>{setSelectedNewsId(id);document.getElementById("eye-lite-context")?.scrollIntoView({block:"start"});};
  return <div className="veto-client-shell vel-shell vi-eye" data-veto-eye-lite="market-intelligence-v6">
    <a href="#veto-eye-lite-main" className="vel-skip">{ru?"Перейти к обзору":"Skip to observatory"}</a>
    <header className="vel-top">
      <Link to="/" className="vel-wordmark" aria-label="VETO home">
        <img src="/veto-mark.svg" alt="" width={34} height={34}/>
        <span><strong>VETO</strong><small>INTELLIGENCE</small></span>
      </Link>
      <nav className="vel-nav" aria-label={ru?"Продукты VETO":"VETO products"}>
        <Link to="/veto-charts" className="vel-nav-item"><ChartCandlestick size={15} aria-hidden="true"/> Charts</Link>
        <Link to="/eye-lite" className="vel-nav-item vel-nav-item--active" aria-current="page"><Globe2 size={15} aria-hidden="true"/> Eye Lite</Link>
      </nav>
      <div className="vel-top-actions">
        <button type="button" className="vel-language" onClick={toggleLanguage} aria-label={ru?"Switch to English":"Переключить на русский"}>{ru?"RU":"EN"}</button>
        <Link to="/account" className="vel-account">{ru?"Кабинет":"Account"}</Link>
      </div>
    </header>
    <main id="veto-eye-lite-main" className="vel-main">
      <div className="vel-intro vi-product-masthead vi-customer-compact">
        <div className="vel-copy">
          <div className="vel-kicker"><span aria-hidden="true" className="vel-kicker-dot"/> {ru?"Глобальная аналитика":"Global intelligence"}</div>
          <h1>VETO Eye Lite</h1>
          <p>{ru
            ?"Отслеживайте режим рынка, глобальные события и их возможное влияние на выбранный актив."
             :"Track market regimes, global events and their potential impact on the selected asset."}</p>
          <div className="vel-intro-rail">
            <span><ShieldCheck size={14} aria-hidden="true"/>{ru?"ПРОВЕРЯЕМЫЕ ИСТОЧНИКИ":"VERIFIABLE SOURCES"}</span>
            <Link to="/veto-charts"><ArrowLeft size={15} aria-hidden="true"/>{ru?"К графикам":"Back to Charts"}</Link>
          </div>
        </div>
        <VetoProductArt kind="eye"/>
      </div>
      <nav className="vi-eye-index" aria-label={ru?"Разделы Eye Lite":"Eye Lite sections"}>
        <a href="#eye-market">{ru?"Рынок":"Market overview"}</a>
        <a href="#eye-impact">{ru?"Влияние и риски":"Impact & risk"}</a>
        <a href="#eye-lite-context">{ru?"Новости и источники":"News & sources"}</a>
        <a href="#eye-global">{ru?"Глобальная карта":"Global map"}</a>
      </nav>
      <section id="eye-market" className="vi-eye-section">
        <VetoEyeMarketBar report={marketReport} ru={ru} selected={selectedMarket} onSelect={setSelectedMarket}
          marketState={marketState} onRetry={reloadMarket}/>
      </section>
      <section id="eye-impact" className="vi-eye-section">
        <VetoEyeTraderBrief ru={ru} data={liveContext} market={marketReport} marketState={marketState}
          selectedMarket={selectedMarket} onSelectMarket={setSelectedMarket} onInspect={inspectNews} snapshotState={liveState}/>
      </section>
      <VetoEyeContextBoard data={liveContext} state={liveState} reload={reload} ru={ru}
        selectedNewsId={selectedNewsId} onNewsSelect={setSelectedNewsId}/>
      <section id="eye-global" ref={map} className="vi-eye-section" aria-labelledby="eye-globe-title">
        <h2 id="eye-globe-title" className="sr-only">{ru ? "Глобальная карта" : "Global map"}</h2>
        <div className="vel-world-frame">
          {showMap ? <Suspense fallback={<p className="vel-world-placeholder" role="status">{ru ? "Загрузка карты…" : "Loading map…"}</p>}>
            <VetoWorldEye ru={ru} symbol={selectedMarket} decisionCurrent={false} decisionLabel="" publicMode liteMode
              context={liveContext} contextReady={liveState==="ready"} onContextInspect={inspectNews}
              marketReport={marketReport} selectedMarket={selectedMarket}/>
          </Suspense> : <div className="vel-world-placeholder">
            <button type="button" className="vi-action" onClick={() => setShowMap(true)}>
              <Globe2 size={16} aria-hidden="true"/>{ru ? "Загрузить глобальную карту" : "Load global map"}
            </button>
          </div>}
        </div>
      </section>
      <div className="vel-research-footer">
        <div>
          <span>{ru?"КАК ЧИТАТЬ КАРТУ":"HOW TO READ THE MAP"}</span>
          <p>{ru?"Точки — подтверждённые места публикаций и географические ориентиры. Связи с активами обозначают гипотезы для проверки, не доказанные потоки капитала."
            :"Pins locate official publications and geographical reference points. Asset links are research hypotheses, not evidence of capital flows."}</p>
        </div>
        <Link to="/veto-charts">{ru?"Открыть торговый терминал":"Open trading terminal"}<ArrowUpRight size={16} aria-hidden="true"/></Link>
      </div>
    </main>
    <footer className="vel-footer"><span>VETO / EYE LITE</span><span>{ru?"Источники по доступности: ФРС · ЕС · Банк России · Ведомости · ForkLog · BBC · CoinDesk · Bluesky · NASA · USGS":"Sources when available: Fed · EU · Central Bank of Russia · Vedomosti · ForkLog · BBC · CoinDesk · Bluesky · NASA · USGS"}</span></footer>
  </div>;
}
