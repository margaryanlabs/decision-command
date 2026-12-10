import { lazy, Suspense, useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import { Link } from "@tanstack/react-router";
import {useI18n} from "@/lib/i18n";
import {VetoLanguageSwitcher} from "@/components/charts/veto-language-switcher";
import {EYE_LITE_SHELL} from "@/lib/veto-eye-lite-copy";
import {chartsProductSite} from "@/lib/veto-charts-public-seo";
import {VetoAtlasStream} from "./veto-atlas-stream";
import {VetoAtlasSentinel} from "./veto-atlas-sentinel";
import type {AtlasConnectionFocus} from "@/domain/veto-atlas-connection-focus";
import { ArrowLeft, ArrowUpRight, ChartCandlestick, Globe2, ShieldCheck, LayoutDashboard, Activity, Newspaper, Search } from "lucide-react";
import { useVetoEyeLiveContext, VetoEyeContextBoard } from "./veto-eye-lite-context";
import { useEyeLiteMarketReport,VetoEyeMarketBar } from "./veto-eye-market-lens";
import type { EyeMarketSymbol } from "@/domain/eye-lite-market";
import {continuityHref,type ContinuityAsset} from "@/domain/veto-global-continuity";
import { VetoEyeTraderBrief } from "./veto-eye-trader-brief";
import { VetoEyeMarketPulse } from "./veto-eye-market-pulse";
import {VetoEyeGlobalResearch} from "./veto-eye-global-research";
import {VetoEyeWorldBrief,VetoEyeResearchTools} from "./veto-eye-world-brief";
import {buildEyeGlobalDesk} from "@/domain/eye-global-research";
import {useEyeEvidenceClock} from "./use-eye-evidence-clock";
import {EyeCouncilEntry} from "@/components/ai/veto-synapse";
import {VetoDecisionAiHandoff} from "./veto-decision-ai-handoff";
import "./veto-eye-lite-context.css";
import "@/components/world/veto-world-eye.css";
import "./veto-eye-lite.css";
import "./veto-eye-v5.css";
import "./veto-eye-v6.css";
import "./veto-eye-market-directory.css";
import "./veto-eye-carbon.css";
import "./veto-eye-v161-neutral.css";
import "./veto-responsive-eye.css";
import "./veto-eye-workspace.css";
import {eyeWorkspaceForAnchor,type EyeWorkspace} from "@/domain/eye-workspace";

const VetoWorldEye = lazy(() => import("@/components/world/veto-world-eye").then(module => ({ default: module.VetoWorldEye })));

/** A read-only Charts product room, not the institutional Intelligence terminal. */
export function VetoEyeLitePage({initialAsset="BTC"}:{initialAsset?:ContinuityAsset}={}) {
  const {locale}=useI18n();
  const ru=locale==="ru";
  const eye=EYE_LITE_SHELL[locale];
  const [selectedNewsId,setSelectedNewsId]=useState("");
  const [connectionRequest,setConnectionRequest]=useState<{revision:number;focus:AtlasConnectionFocus|null}|null>(null);
  const connectionRevision=useRef(0);
  const [workspace,setWorkspace]=useState<EyeWorkspace>("overview");
  const pendingAnchor=useRef<string|null>(null);
  const [navigationRevision,setNavigationRevision]=useState(0);
  const reveal=(id:string)=>{
    const target=document.getElementById(id);
    const owner=target?.closest<HTMLElement>("[data-eye-workspace]")?.dataset["eyeWorkspace"];
    const next=eyeWorkspaceForAnchor(id)??(owner==="overview"||owner==="world"||owner==="markets"||owner==="analysis"||owner==="news"?owner:null);
    if(!next)return false;
    pendingAnchor.current=id;setWorkspace(next);setNavigationRevision(v=>v+1);
    return true;
  };
  useEffect(()=>{
    const fromHash=()=>{const id=window.location.hash.slice(1);if(id)reveal(id);else{pendingAnchor.current=null;setWorkspace("overview");setNavigationRevision(v=>v+1);}};
    fromHash();window.addEventListener("hashchange",fromHash);window.addEventListener("popstate",fromHash);
    return()=>{window.removeEventListener("hashchange",fromHash);window.removeEventListener("popstate",fromHash);};
  },[]);
  useEffect(()=>{
    const id=pendingAnchor.current;
    if(!id)return;
    const frame=window.requestAnimationFrame(()=>{
      if(pendingAnchor.current!==id)return;
      const target=document.getElementById(id);
      if(target&&!target.closest("[hidden]"))target.scrollIntoView({block:"start"});
      pendingAnchor.current=null;
    });
    return()=>window.cancelAnimationFrame(frame);
  },[workspace,navigationRevision]);
  const onWorkspaceLink=(event:MouseEvent<HTMLDivElement>)=>{
    if(event.defaultPrevented||event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
    if(!(event.target instanceof Element))return;
    const anchor=event.target.closest<HTMLAnchorElement>('a[href^="#"]');
    const id=anchor?.getAttribute("href")?.slice(1);
    if(!id||!reveal(id))return;
    event.preventDefault();
    if(window.location.hash!=="#"+id)window.location.hash=id;
  };
  const [showMap, setShowMap] = useState(false);
  const map = useRef<HTMLElement>(null);
  useEffect(() => {
    if (chartsProductSite || workspace!=="world" || showMap || !map.current) return;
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
  }, [showMap,workspace]);
  const [selectedMarket,setSelectedMarket]=useState<EyeMarketSymbol>(initialAsset);
  const {report:marketReport,state:marketState,reload:reloadMarket}=useEyeLiteMarketReport(selectedMarket);
  const {data:liveContext,state:liveState,reload}=useVetoEyeLiveContext();
  const evidenceNow=useEyeEvidenceClock();
  const desk=useMemo(()=>buildEyeGlobalDesk(liveContext,liveState,marketReport,marketState,evidenceNow,selectedMarket),[liveContext,liveState,marketReport,marketState,evidenceNow,selectedMarket]);
  const inspectConnections=(focus:AtlasConnectionFocus|null)=>{setConnectionRequest({revision:++connectionRevision.current,focus});reveal("veto-eye-impact-research");if(window.location.hash!=="#veto-eye-impact-research")window.location.hash="veto-eye-impact-research";};
  const inspectNews=(id:string)=>{setSelectedNewsId(id);reveal("eye-lite-context");if(window.location.hash!=="#eye-lite-context")window.location.hash="eye-lite-context";};
  return <div className="veto-client-shell vel-shell vi-eye" data-veto-eye-lite="market-intelligence-v6" data-veto-atlas={chartsProductSite?"global-observation":undefined} data-eye-active-workspace={workspace} onClick={onWorkspaceLink}>
    <a href="#veto-eye-lite-main" className="vel-skip">{eye.skip}</a>
    <header className="vel-top">
      <Link to="/" className="vel-wordmark" aria-label="VETO home">
        <img src="/veto-mark.svg" alt="" width={34} height={34}/>
        <span><strong>VETO</strong><small>EYE</small></span>
      </Link>
      <nav className="vel-nav" aria-label={ru?"Продукты VETO":"VETO products"}>
        {continuityHref("charts",selectedMarket,ru)?<a href={continuityHref("charts",selectedMarket,ru)!} className="vel-nav-item" referrerPolicy="no-referrer"><ChartCandlestick size={15} aria-hidden="true"/> Charts · {selectedMarket}</a>:<Link to="/veto-charts" className="vel-nav-item"><ChartCandlestick size={15} aria-hidden="true"/> Charts</Link>}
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
          <h1>{chartsProductSite?"VETO ATLAS":"VETO EYE"}</h1>
          <p>{chartsProductSite?(ru?"Глобальные наблюдения, рыночные связи и проверяемые источники.":"Global observation, market relationships and auditable sources."):eye.description}</p>
          <div className="vel-intro-rail">
            <span><ShieldCheck size={14} aria-hidden="true"/>{eye.sources}</span>
            <Link to="/veto-charts"><ArrowLeft size={15} aria-hidden="true"/>{eye.back}</Link>
          </div>
        </div>
      </div>
      <nav className="vel-workspace-nav" aria-label={ru?"Рабочие пространства EYE":"EYE workspaces"}>
        <a href="#eye-world-brief" aria-current={workspace==="overview"?"page":undefined}><LayoutDashboard size={18} aria-hidden="true"/><span>{ru?"Обзор":"Overview"}</span></a>
        <a href="#eye-global" aria-current={workspace==="world"?"page":undefined}><Globe2 size={18} aria-hidden="true"/><span>{chartsProductSite?(ru?"Поток":"Stream"):(ru?"Мир":"World")}</span></a>
        <a href="#eye-intelligence-network" aria-current={workspace==="markets"?"page":undefined}><ChartCandlestick size={18} aria-hidden="true"/><span>{ru?"Рынки":"Markets"}</span></a>
        <a href="#eye-pulse" aria-current={workspace==="analysis"?"page":undefined}><Activity size={18} aria-hidden="true"/><span>{ru?"Аналитика":"Analysis"}</span></a>
        <a href="#eye-lite-context" aria-current={workspace==="news"?"page":undefined}><Newspaper size={18} aria-hidden="true"/><span>{ru?"Новости":"News"}</span></a>
      </nav>
      <nav className="vel-workspace-shortcuts" hidden={workspace==="overview"||workspace==="world"} aria-label={ru?"Быстрые действия":"Workspace shortcuts"}>
        {workspace==="markets"&&<><a href="#eye-intelligence-network">{ru?"Мировые рынки":"Global markets"}</a><a href="#eye-market">{eye.market} · Hyperliquid</a><Link to="/world-macro">{ru?"Макроэкономика":"World Macro"}</Link><Link to="/treasury-rates">{ru?"Ставки":"Treasury Rates"}</Link></>}
        {workspace==="analysis"&&<><a href="#eye-pulse">Market Pulse</a><a href="#veto-eye-impact-research">Impact Graph</a><a href="#eye-research-tools"><Search size={14} aria-hidden="true"/>{ru?"Сравнения":"Comparisons"}</a><a href="#eye-council">Council</a></>}
        {workspace==="news"&&<><a href="#eye-impact">{eye.impact}</a><a href="#eye-lite-context">{eye.news}</a></>}
      </nav>
      <div className="vi-eye-section vel-workspace-panel" data-eye-workspace="overview" hidden={workspace!=="overview"}>
        <VetoEyeWorldBrief ru={ru} desk={desk} market={marketReport} selectedMarket={selectedMarket} onInspect={inspectNews} onRefresh={()=>{reload();reloadMarket();}}/>
        {chartsProductSite&&<VetoAtlasSentinel ru={ru} report={marketReport} state={marketState} now={evidenceNow} onRefresh={reloadMarket}/>}
      </div>
      <section id="eye-global" ref={map} className="vi-eye-section vel-workspace-panel" data-eye-workspace="world" hidden={workspace!=="world"} aria-labelledby="eye-globe-title">
        {chartsProductSite?<><h2 id="eye-globe-title" className="sr-only">{ru?"Глобальное наблюдение":"Global observation"}</h2><VetoAtlasStream ru={ru} desk={desk} onInspect={inspectNews} onRefresh={reload} onConnect={inspectConnections}/></>:<>
        <div className="vel-global-tape-heading"><h2 id="eye-globe-title">{eye.map}</h2><p>{ru?"Финансовые центры, официальные публикации и события с географической привязкой.":"Financial centers, official publications and geographically located events."}</p></div>
        <div className="vel-world-frame">
          {showMap ? <Suspense fallback={<p className="vel-world-placeholder" role="status">{eye.loading}</p>}>
            <VetoWorldEye ru={ru} symbol={selectedMarket} decisionCurrent={false} decisionLabel="" publicMode liteMode workspaceVisible={workspace==="world"}
              context={liveContext} contextReady={liveState==="ready"} onContextInspect={inspectNews}
              selectedMarket={selectedMarket}/>
          </Suspense> : <div className="vel-world-placeholder">
            <button type="button" className="vi-action" onClick={() => setShowMap(true)}>
              <Globe2 size={16} aria-hidden="true"/>{eye.load}
            </button>
          </div>}
        </div>
        </>}
      </section>
      <div className="vi-eye-section vel-workspace-panel" data-eye-workspace="markets" hidden={workspace!=="markets"}>
        <VetoEyeGlobalResearch ru={ru} desk={desk} onInspect={inspectNews}/>
      </div>
      <div className="vi-eye-section vel-workspace-panel" data-eye-workspace="analysis" hidden={workspace!=="analysis"}><VetoEyeResearchTools ru={ru}/></div>
      <div id="eye-council" className="vel-workspace-panel" data-eye-workspace="analysis" hidden={workspace!=="analysis"}><EyeCouncilEntry ru={ru}/></div>
      <section id="eye-market" className="vi-eye-section vel-workspace-panel" data-eye-workspace="markets" hidden={workspace!=="markets"}
        aria-label={ru?"Цифровые активы: подтверждённые данные площадки":"Digital assets: verified venue observations"}>
        <div className="vel-global-tape-heading">
          <h2>{ru?"Цифровые активы · торговая площадка":"Digital assets · venue observations"}</h2>
          <p>{ru?"Следующие котировки относятся только к перпетуалам Hyperliquid, не ко всем мировым рынкам.":
            "The following quotes are Hyperliquid perpetuals only — not a proxy for all global markets."}</p>
        </div>
        <VetoEyeMarketBar report={marketReport} ru={ru} selected={selectedMarket} onSelect={setSelectedMarket}
          marketState={marketState} onRetry={reloadMarket}/>
        <VetoDecisionAiHandoff symbol={selectedMarket} ru={ru}/>
      </section>
      <section className="vi-eye-section vel-workspace-panel" data-eye-workspace="analysis" hidden={workspace!=="analysis"} aria-label="Market Pulse">
        <VetoEyeMarketPulse ru={ru} selectedMarket={selectedMarket} market={marketReport}
          marketState={marketState} data={liveContext} snapshotState={liveState} onInspect={inspectNews} connectionRequest={connectionRequest}/>
      </section>
      <section id="eye-impact" className="vi-eye-section vel-workspace-panel" data-eye-workspace="news" hidden={workspace!=="news"}>
        <VetoEyeTraderBrief ru={ru} data={liveContext} market={marketReport} marketState={marketState}
          selectedMarket={selectedMarket} onSelectMarket={setSelectedMarket} onInspect={inspectNews} snapshotState={liveState}/>
      </section>
      <div className="vel-workspace-panel" data-eye-workspace="news" hidden={workspace!=="news"}><VetoEyeContextBoard data={liveContext} state={liveState} reload={reload} ru={ru}
        selectedNewsId={selectedNewsId} onNewsSelect={setSelectedNewsId}/></div>
      <div className="vel-research-footer" hidden={workspace!=="overview"&&workspace!=="world"}>
        <div>
          <span>{chartsProductSite?(ru?"Исследование источников":"Source research"):eye.mapGuide}</span>
          <p>{chartsProductSite?(ru?"Публикации, котировки и гипотезы имеют разные типы доказательств.":"Publications, quotes and hypotheses carry different evidence types."):eye.mapInfo}</p>
        </div>
        <Link to="/veto-charts">{eye.openTerminal}<ArrowUpRight size={16} aria-hidden="true"/></Link>
      </div>
    </main>
    <footer className="vel-footer"><span>{chartsProductSite?"VETO / ATLAS":"VETO / EYE"}</span><span>{ru?"Источники по доступности: ФРС · ЕС · Банк России · Ведомости · ForkLog · BBC · CoinDesk · Bluesky · NASA · USGS":"Sources when available: Fed · EU · Central Bank of Russia · Vedomosti · ForkLog · BBC · CoinDesk · Bluesky · NASA · USGS"}</span></footer>
  </div>;
}
