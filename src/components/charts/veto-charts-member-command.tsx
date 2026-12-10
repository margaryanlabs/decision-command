import { ArrowUpRight, Bookmark, ChartCandlestick, ChevronDown, CreditCard, ShieldCheck, BrainCircuit, Globe2 } from "lucide-react";
import { lazy, Suspense, useState, type ReactNode } from "react";
import {continuityHref} from "@/domain/veto-global-continuity";
import { chartLinkForMarketContext } from "@/domain/veto-charts-v74-market-links";
import type { ChartsAccountTab } from "@/domain/veto-charts-account-route";
import { RENAISSANCE_WORKSPACES } from "@/domain/veto-charts-workspaces";
import { localizedPublicHref, chartsProductSite } from "@/lib/veto-charts-public-seo";
import { decisionAiNavigationAvailable } from "@/domain/veto-pcc-ai-handoff";
import "./veto-platform.css";
import "./veto-member-experience.css";
import "./veto-today-responsive.css";
import { VetoTodayCalendar } from "./veto-today-calendar";
import { VetoAtlasWatch } from "./veto-atlas-watch";

const VetoAccountMarketBrief = lazy(() => import("./veto-account-market-brief")
  .then(module => ({ default: module.VetoAccountMarketBrief })));

type Props = {
  ru: boolean;
  displayName: string;
  plan: string | null;
  activeUntil: string | null;
  helix: boolean;
  lastSymbol: string | null;
  lastInterval: string | null;
  onClearResume?: () => boolean;
  favoriteSymbols: readonly string[];
  observationOwner?: string | null;
  onSection: (section: ChartsAccountTab) => void;
  children: ReactNode;
  decisionBrief?: ReactNode;
  notificationInbox?: ReactNode;
};

export function VetoChartsMemberCommand({
  ru, displayName, plan, activeUntil, helix, lastSymbol, lastInterval, onClearResume, favoriteSymbols, observationOwner, onSection, children, decisionBrief, notificationInbox,
}: Props) {
  const [marketBriefOpen, setMarketBriefOpen] = useState(true);
  const [clearFailed,setClearFailed] = useState(false);
  const favoriteCount = favoriteSymbols.length;
  const href = (path:string) => localizedPublicHref(path,ru?"ru":"en");
  const marketHref = lastSymbol ? chartLinkForMarketContext(lastSymbol, null) : null;
  const exactHref = lastSymbol && lastInterval ? chartLinkForMarketContext(lastSymbol, lastInterval) : null;
  const resume = marketHref && lastSymbol ? (exactHref && lastInterval ? lastSymbol + " · " + lastInterval.toUpperCase() : lastSymbol) : null;
  const expiryDate = activeUntil ? new Date(activeUntil) : null;
  const expiry = expiryDate && Number.isFinite(expiryDate.getTime())
    ? new Intl.DateTimeFormat(ru ? "ru-RU" : "en-US", { dateStyle: "medium", timeZone: "UTC" }).format(expiryDate) : null;
  const name = displayName.trim();
  const greeting = ru ? "С возвращением" : "Welcome back";
  const favorites = new Intl.NumberFormat(ru ? "ru-RU" : "en-US").format(favoriteCount);

  return <section className="vi-workspace vi-member ve-member" data-veto-member-command aria-label={ru ? "Обзор кабинета" : "Account overview"}>
    <header className="ve-welcome">
      <div className="ve-welcome-identity">
        <span className="ve-mark-frame" aria-hidden="true">
          <img className="ve-mark" src="/veto-mark.svg" width={44} height={44} alt=""/>
        </span>
        <div>
          <p className="ve-welcome-label">VETO Today · {ru?"Личный обзор":"Personal overview"}</p>
          <h1>{name ? <>{greeting}, <bdi>{name}</bdi></> : greeting}</h1>
        </div>
      </div>
      <div className="ve-resume">
        {resume && <span>{resume}</span>}
        <a className="vi-action vi-action--primary" href={href(exactHref ?? marketHref ?? RENAISSANCE_WORKSPACES.terminal)}>
          <ChartCandlestick size={17} aria-hidden="true"/>
          {resume ? (ru ? "Вернуться к графику" : "Resume chart") : (ru ? "Открыть графики" : "Open Charts")}
        </a>
        {resume&&onClearResume&&<button type="button" className="vi-action" onClick={()=>setClearFailed(!onClearResume())}>{ru?"Удалить сохранённый переход":"Clear saved shortcut"}</button>}
        {resume&&<small>{ru?"Сохранённый переход в этом браузере, не подтверждение текущего рынка.":"Saved shortcut in this browser, not proof of current market availability."}</small>}
        {clearFailed&&resume&&<small role="status">{ru?"Удаление не подтверждено":"Removal not confirmed"}</small>}
      </div>
    </header>
    <div className="ve-account-links" role="group" aria-label={ru ? "Доступ и сохранённые рынки" : "Access and saved markets"}>
      <button className="ve-account-link" type="button" onClick={() => onSection("membership")}>
        <CreditCard size={17} aria-hidden="true"/>
        <span>
          <span>{ru ? "Подписка" : "Membership"}</span>
          <strong>{plan ?? (ru ? "Проверить доступ" : "Check access")}</strong>
          {expiry && activeUntil && <time dateTime={activeUntil}>{(ru ? "До " : "Until ") + expiry + " UTC"}</time>}
        </span>
        <ArrowUpRight size={15} aria-hidden="true"/>
      </button>
      <button className="ve-account-link" type="button" onClick={() => onSection("workspaces")}>
        <ShieldCheck size={17} aria-hidden="true"/>
        <span>
          <span>{ru ? "Мои рабочие пространства" : "My Workspaces"}</span>
          <strong>{helix ? "Charts · AI · HELIX" : "Charts · AI"}</strong>
        </span>
        <ArrowUpRight size={15} aria-hidden="true"/>
      </button>
      <button className="ve-account-link" type="button" onClick={() => onSection("watchlist")}>
        <Bookmark size={17} aria-hidden="true"/>
        <span>
          <span>{ru ? "Сохранённые рынки" : "Saved markets"}</span>
          <strong>{favoriteCount ? favorites : (ru ? "Добавить рынок" : "Add a market")}</strong>
        </span>
        <ArrowUpRight size={15} aria-hidden="true"/>
      </button>
    </div>
    {chartsProductSite&&<nav className="ve-account-links" aria-label={ru?"Продолжить исследование":"Continue research"} data-renaissance-today-links>
      {decisionAiNavigationAvailable(chartsProductSite,import.meta.env["VITE_CHARTS_REVIEW"])&&<a className="ve-account-link" href={continuityHref("ai",lastSymbol,ru)??href(RENAISSANCE_WORKSPACES.ai)} referrerPolicy="no-referrer"><BrainCircuit size={17} aria-hidden="true"/><span><strong>VETO AI</strong><span>{continuityHref("ai",lastSymbol,ru)?lastSymbol+" · "+(ru?"Только актив":"Asset only"):(ru?"Отдельная проверка доступа":"Separate access check")}</span></span><ArrowUpRight size={15} aria-hidden="true"/></a>}
      <a className="ve-account-link" href={continuityHref("atlas",lastSymbol,ru)??href(RENAISSANCE_WORKSPACES.atlas)} referrerPolicy="no-referrer"><Globe2 size={17} aria-hidden="true"/><span><strong>VETO ATLAS</strong><span>{continuityHref("atlas",lastSymbol,ru)?lastSymbol+" · "+(ru?"Только актив":"Asset only"):(ru?"Глобальное наблюдение":"Global observation")}</span></span><ArrowUpRight size={15} aria-hidden="true"/></a>
      {helix&&<a className="ve-account-link" href={href(RENAISSANCE_WORKSPACES.helix+"?mode=paper")}><ShieldCheck size={17} aria-hidden="true"/><span><strong>HELIX Private</strong><span>{ru?"Paper · проверка доступа":"Paper · access check"}</span></span><ArrowUpRight size={15} aria-hidden="true"/></a>}
    </nav>}
    <section className="pcc-financial-brief" aria-label={ru?"Персональный финансовый обзор":"Personal Financial Brief"} data-pcc-financial-brief>
      <header><small>VETO / PERSONAL INTELLIGENCE</small><h2>{ru?"Персональный финансовый обзор":"Personal Financial Brief"}</h2><p>{ru?"Рынки, решения и виртуальный капитал — отдельные источники.":"Markets, decisions and virtual capital — separate sources."}</p></header>
    {favoriteCount > 0 && <details className="ve-market-brief" data-today-market-pulse open={marketBriefOpen} onToggle={event => setMarketBriefOpen(event.currentTarget.open)}>
      <summary>
        <span><ChartCandlestick size={17} aria-hidden="true"/>{ru ? "Что изменилось на моих рынках?" : "What changed in my markets?"}</span>
        <span>Hyperliquid · 24 {ru ? "ч" : "h"} <ChevronDown size={15} aria-hidden="true"/></span>
      </summary>
      {marketBriefOpen && <Suspense fallback={<p className="ve-market-brief-loading" role="status">{ru ? "Загрузка снимка…" : "Loading market snapshot…"}</p>}>
        <VetoAccountMarketBrief key={observationOwner??"guest"} symbols={favoriteSymbols} ru={ru} owner={observationOwner??null}/>
      </Suspense>}
    </details>}
    {favoriteCount===0&&<p className="pcc-brief-empty">{ru?"Нет сохранённых рынков.":"No saved markets."} <button className="vi-action" type="button" onClick={()=>onSection("watchlist")}>{ru?"Добавить рынок":"Add a market"}</button></p>}
    {chartsProductSite&&<VetoTodayCalendar ru={ru}/>}
    <TodayInbox key={observationOwner??"guest"} ru={ru} inbox={notificationInbox} onWatch={()=>onSection("watch")}/>
    {chartsProductSite&&observationOwner&&<VetoAtlasWatch key={observationOwner} expectedOwner={observationOwner} ru={ru}/>}
    <div className="pcc-overview-decisions">{decisionBrief}</div>
    <div className="pcc-overview-paper">{children}</div>
    <div className="pcc-brief-risk"><div><h3>{ru?"Риск и наблюдения":"Risk & watch"}</h3><p>{ru?"Совокупный риск реального капитала не подтверждён. Проверьте доступные данные в центре риска.":"Combined real-capital risk is not verified. Review available data in Risk Center."}</p></div><div><button type="button" className="vi-action" onClick={()=>onSection("risk")}>{ru?"Риск":"Risk Center"}</button><button type="button" className="vi-action" onClick={()=>onSection("watch")}>{ru?"Наблюдения":"Watch Center"}</button></div></div>
    </section>


  </section>;
}

/** Existing authenticated inbox is mounted only on explicit expansion. */
function TodayInbox({ru,inbox,onWatch}:{ru:boolean;inbox:ReactNode;onWatch:()=>void}){
 const [open,setOpen]=useState(false);
 return <details className="ve-market-brief" open={open} onToggle={e=>setOpen(e.currentTarget.open)} data-today-intelligence-inbox>
  <summary><span>{ru?"Уведомления и наблюдения":"Intelligence inbox"}</span><span>{ru?"Ценовые алерты":"Price alerts"} <ChevronDown size={15} aria-hidden="true"/></span></summary>
  {open&&<div className="ve-market-brief-body">
   {inbox??<p role="status">{ru?"Серверный журнал недоступен в этой сессии или сборке.":"Server inbox unavailable in this session or build."}</p>}
   <button className="vi-action" type="button" onClick={onWatch}>{ru?"Все наблюдения":"Open Watch Center"}</button>
  </div>}
 </details>;
}
