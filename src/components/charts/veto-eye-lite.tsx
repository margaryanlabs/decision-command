import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import {useI18n} from "@/lib/i18n";
import {VetoLanguageSwitcher} from "@/components/charts/veto-language-switcher";
import {EYE_LITE_SHELL} from "@/lib/veto-eye-lite-copy";
import { ArrowLeft, ArrowUpRight, ChartCandlestick, Globe2, ShieldCheck } from "lucide-react";
import { useVetoEyeLiveContext, VetoEyeContextBoard } from "./veto-eye-lite-context";
import { useEyeLiteMarketReport,VetoEyeMarketBar } from "./veto-eye-market-lens";
import type { EyeMarketSymbol } from "@/domain/eye-lite-market";
import { VetoEyeTraderBrief } from "./veto-eye-trader-brief";
import { VetoEyeMarketPulse } from "./veto-eye-market-pulse";
import {VetoEyeGlobalResearch} from "./veto-eye-global-research";
import {VetoEyeWorldBrief,VetoEyeResearchTools} from "./veto-eye-world-brief";
import {buildEyeGlobalDesk} from "@/domain/eye-global-research";
import {useEyeEvidenceClock} from "./use-eye-evidence-clock";
import {EyeCouncilEntry} from "@/components/ai/veto-synapse";
import "./veto-eye-lite-context.css";
import "@/components/world/veto-world-eye.css";
import "./veto-eye-lite.css";
import "./veto-eye-v5.css";
import "./veto-eye-v6.css";
import "./veto-eye-market-directory.css";
import "./veto-eye-carbon.css";
import "./veto-eye-v161-neutral.css";
import "./veto-responsive-eye.css";

const VetoWorldEye = lazy(() => import("@/components/world/veto-world-eye").then(module => ({ default: module.VetoWorldEye })));

/** A read-only Charts product room, not the institutional Intelligence terminal. */
export function VetoEyeLitePage() {
  const {locale}=useI18n();
  const ru=locale==="ru";
  const eye=EYE_LITE_SHELL[locale];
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
  const evidenceNow=useEyeEvidenceClock();
  const desk=useMemo(()=>buildEyeGlobalDesk(liveContext,liveState,marketReport,marketState,evidenceNow,selectedMarket),[liveContext,liveState,marketReport,marketState,evidenceNow,selectedMarket]);
  const inspectNews=(id:string)=>{setSelectedNewsId(id);document.getElementById("eye-lite-context")?.scrollIntoView({block:"start"});};
  return <div className="veto-client-shell vel-shell vi-eye" data-veto-eye-lite="market-intelligence-v6">
    <a href="#veto-eye-lite-main" className="vel-skip">{eye.skip}</a>
    <header className="vel-top">
      <Link to="/" className="vel-wordmark" aria-label="VETO home">
        <img src="/veto-mark.svg" alt="" width={34} height={34}/>
        <span><strong>VETO</strong><small>EYE</small></span>
      </Link>
      <nav className="vel-nav" aria-label={ru?"Продукты VETO":"VETO products"}>
        <Link to="/veto-charts" className="vel-nav-item"><ChartCandlestick size={15} aria-hidden="true"/> Charts</Link>
        <Link to="/eye-lite" className="vel-nav-item vel-nav-item--active" aria-current="page"><Globe2 size={15} aria-hidden="true"/> VETO EYE</Link>
      </nav>
      <div className="vel-top-actions">
        <div className="vel-language"><VetoLanguageSwitcher mode="compact" /></div>
        <Link to="/account" className="vel-account">{eye.account}</Link>
      </div>
    </header>
    <main id="veto-eye-lite-main" className="vel-main">
      <div className="vel-intro vi-product-masthead vi-customer-compact vel-observatory-masthead">
        <div className="vel-copy">
          <div className="vel-kicker"><span aria-hidden="true" className="vel-kicker-dot"/> {eye.kicker}</div>
          <h1>VETO EYE</h1>
          <p>{eye.description}</p>
          <div className="vel-intro-rail">
            <span><ShieldCheck size={14} aria-hidden="true"/>{eye.sources}</span>
            <Link to="/veto-charts"><ArrowLeft size={15} aria-hidden="true"/>{eye.back}</Link>
          </div>
        </div>
      </div>
      <nav className="vi-eye-index vel-command-nav" aria-label={ru?"Разделы VETO EYE":"VETO EYE sections"}>
        <div className="vel-command-nav__primary">
          <a href="#eye-world-brief">{ru?"Сводка":"Briefing"}</a>
          <a href="#eye-global">{eye.map}</a>
          <a href="#eye-intelligence-network">{ru?"Мировые рынки":"Global markets"}</a>
          <a href="#eye-pulse">{ru?"Движение рынка":"Market Pulse"}</a>
          <a href="#veto-eye-impact-research">{ru?"Связи":"Impact Graph"}</a>
          <a href="#eye-lite-context">{eye.news}</a>
        </div>
        <details className="vel-command-nav__more">
          <summary>{ru?"Инструменты":"Tools"}</summary>
          <div>
            <a href="#eye-research-tools">{ru?"Исследования":"Research"}</a>
            <a href="#eye-market">{ru?"Цифровые активы":"Digital assets"}</a>
            <a href="#eye-impact">{eye.impact}</a>
            <Link to="/world-macro">{ru?"Мировая макроэкономика":"World Macro"}</Link>
            <Link to="/treasury-rates">{ru?"Ставки Казначейства США":"U.S. Treasury Rates"}</Link>
          </div>
        </details>
      </nav>
      <div className="vi-eye-section">
        <VetoEyeWorldBrief ru={ru} desk={desk} market={marketReport} selectedMarket={selectedMarket} onInspect={inspectNews} onRefresh={()=>{reload();reloadMarket();}}/>
      </div>
      <section id="eye-global" ref={map} className="vi-eye-section" aria-labelledby="eye-globe-title">
        <div className="vel-global-tape-heading"><h2 id="eye-globe-title">{eye.map}</h2><p>{ru?"Финансовые центры, официальные публикации и события с географической привязкой.":"Financial centers, official publications and geographically located events."}</p></div>
        <div className="vel-world-frame">
          {showMap ? <Suspense fallback={<p className="vel-world-placeholder" role="status">{eye.loading}</p>}>
            <VetoWorldEye ru={ru} symbol={selectedMarket} decisionCurrent={false} decisionLabel="" publicMode liteMode
              context={liveContext} contextReady={liveState==="ready"} onContextInspect={inspectNews}
              selectedMarket={selectedMarket}/>
          </Suspense> : <div className="vel-world-placeholder">
            <button type="button" className="vi-action" onClick={() => setShowMap(true)}>
              <Globe2 size={16} aria-hidden="true"/>{eye.load}
            </button>
          </div>}
        </div>
      </section>
      <div className="vi-eye-section">
        <VetoEyeGlobalResearch ru={ru} desk={desk} onInspect={inspectNews}/>
      </div>
      <div className="vi-eye-section"><VetoEyeResearchTools ru={ru}/></div>
      <EyeCouncilEntry ru={ru}/>
      <section id="eye-market" className="vi-eye-section"
        aria-label={ru?"Цифровые активы: подтверждённые данные площадки":"Digital assets: verified venue observations"}>
        <div className="vel-global-tape-heading">
          <h2>{ru?"Цифровые активы · торговая площадка":"Digital assets · venue observations"}</h2>
          <p>{ru?"Следующие котировки относятся только к перпетуалам Hyperliquid, не ко всем мировым рынкам.":
            "The following quotes are Hyperliquid perpetuals only — not a proxy for all global markets."}</p>
        </div>
        <VetoEyeMarketBar report={marketReport} ru={ru} selected={selectedMarket} onSelect={setSelectedMarket}
          marketState={marketState} onRetry={reloadMarket}/>
      </section>
      <section className="vi-eye-section" aria-label="Market Pulse">
        <VetoEyeMarketPulse ru={ru} selectedMarket={selectedMarket} market={marketReport}
          marketState={marketState} data={liveContext} snapshotState={liveState} onInspect={inspectNews}/>
      </section>
      <section id="eye-impact" className="vi-eye-section">
        <VetoEyeTraderBrief ru={ru} data={liveContext} market={marketReport} marketState={marketState}
          selectedMarket={selectedMarket} onSelectMarket={setSelectedMarket} onInspect={inspectNews} snapshotState={liveState}/>
      </section>
      <VetoEyeContextBoard data={liveContext} state={liveState} reload={reload} ru={ru}
        selectedNewsId={selectedNewsId} onNewsSelect={setSelectedNewsId}/>
      <div className="vel-research-footer">
        <div>
          <span>{eye.mapGuide}</span>
          <p>{eye.mapInfo}</p>
        </div>
        <Link to="/veto-charts">{eye.openTerminal}<ArrowUpRight size={16} aria-hidden="true"/></Link>
      </div>
    </main>
    <footer className="vel-footer"><span>VETO / EYE</span><span>{ru?"Источники по доступности: ФРС · ЕС · Банк России · Ведомости · ForkLog · BBC · CoinDesk · Bluesky · NASA · USGS":"Sources when available: Fed · EU · Central Bank of Russia · Vedomosti · ForkLog · BBC · CoinDesk · Bluesky · NASA · USGS"}</span></footer>
  </div>;
}
