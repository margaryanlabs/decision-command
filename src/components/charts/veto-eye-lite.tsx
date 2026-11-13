import { lazy, Suspense, useState } from "react";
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

const VetoWorldEye = lazy(() => import("@/components/world/veto-world-eye")
  .then(module => ({ default: module.VetoWorldEye })));

/** A read-only Charts product room, not the institutional Intelligence terminal. */
export function VetoEyeLitePage() {
  const {locale,setLocale}=useI18n();
  const ru=locale==="ru";
  const [selectedNewsId,setSelectedNewsId]=useState("");
  const [mapOpen,setMapOpen]=useState(false);
  const [selectedMarket,setSelectedMarket]=useState<EyeMarketSymbol>("BTC");
  const {report:marketReport,state:marketState,reload:reloadMarket}=useEyeLiteMarketReport(selectedMarket);
  const {data:liveContext,state:liveState,reload}=useVetoEyeLiveContext();
  const toggleLanguage=()=>setLocale(ru?"en":"ru");
  const inspectNews=(id:string)=>{setSelectedNewsId(id);document.getElementById("eye-lite-context")?.scrollIntoView({behavior:"smooth",block:"start"});};
  return <div className="veto-client-shell vel-shell" data-veto-eye-lite="market-intelligence-v6">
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
      <div className="vel-intro">
        <div className="vel-copy">
          <div className="vel-kicker"><span aria-hidden="true" className="vel-kicker-dot"/> {ru?"ГЛОБАЛЬНАЯ АНАЛИТИКА / 01":"GLOBAL INTELLIGENCE / 01"}</div>
          <h1>VETO Eye <em>Lite.</em></h1>
          <p>{ru
            ?"Мир — не лента случайных новостей. Исследуйте официальные события, их источник и возможный рыночный контекст."
            :"The world is more than a noisy news feed. Explore official events, original sources and possible market context."}</p>
        </div>
        <div className="vel-intro-rail">
          <span><ShieldCheck size={14} aria-hidden="true"/>{ru?"ПРОВЕРЯЕМЫЕ ИСТОЧНИКИ":"VERIFIABLE SOURCES"}</span>
          <Link to="/veto-charts"><ArrowLeft size={15} aria-hidden="true"/>{ru?"К графикам":"Back to Charts"}</Link>
        </div>
      </div>
      <VetoEyeMarketBar report={marketReport} ru={ru} selected={selectedMarket} onSelect={setSelectedMarket}
        marketState={marketState} onRetry={reloadMarket}/>
      <VetoEyeTraderBrief ru={ru} data={liveContext} market={marketReport} newsState={liveState}
        selectedMarket={selectedMarket} onSelectMarket={setSelectedMarket} onInspect={inspectNews}/>
      <details className="vel-world-frame vel-audit-map" onToggle={event => setMapOpen(event.currentTarget.open)}>
        <summary><Globe2 size={18} aria-hidden="true"/>{ru?"Карта первоисточников":"Source map"}</summary>
        {mapOpen && <Suspense fallback={<p role="status">{ru?"Загружаем карту…":"Loading map…"}</p>}>
          <VetoWorldEye ru={ru} symbol={selectedMarket} decisionCurrent={false} decisionLabel="" publicMode liteMode
            context={liveContext} contextReady={liveState==="ready"} onContextInspect={inspectNews}
            marketReport={marketReport} selectedMarket={selectedMarket}/>
        </Suspense>}
      </details>
      <VetoEyeContextBoard data={liveContext} state={liveState} reload={reload} ru={ru}
        selectedNewsId={selectedNewsId} onNewsSelect={setSelectedNewsId}/>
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
