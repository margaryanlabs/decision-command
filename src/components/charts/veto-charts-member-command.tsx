import { ArrowUpRight, Bookmark, ChartCandlestick, ChevronDown, CreditCard, ShieldCheck } from "lucide-react";
import { lazy, Suspense, useState, type ReactNode } from "react";
import { chartLinkForMarketContext } from "@/domain/veto-charts-v74-market-links";
import type { ChartsAccountTab } from "@/domain/veto-charts-account-route";
import "./veto-platform.css";
import "./veto-member-experience.css";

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
  favoriteSymbols: readonly string[];
  onSection: (section: ChartsAccountTab) => void;
  children: ReactNode;
};

export function VetoChartsMemberCommand({
  ru, displayName, plan, activeUntil, helix, lastSymbol, lastInterval, favoriteSymbols, onSection, children,
}: Props) {
  const [marketBriefOpen, setMarketBriefOpen] = useState(false);
  const favoriteCount = favoriteSymbols.length;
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
          <p className="ve-welcome-label">VETO Command Center</p>
          <h1>{name ? <>{greeting}, <bdi>{name}</bdi></> : greeting}</h1>
        </div>
      </div>
      <div className="ve-resume">
        {resume && <span>{resume}</span>}
        <a className="vi-action vi-action--primary" href={exactHref ?? marketHref ?? "/veto-charts"}>
          <ChartCandlestick size={17} aria-hidden="true"/>
          {resume ? (ru ? "Вернуться к графику" : "Resume chart") : (ru ? "Открыть графики" : "Open Charts")}
        </a>
      </div>
    </header>
    {children}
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
    {favoriteCount > 0 && <details className="ve-market-brief" onToggle={event => setMarketBriefOpen(event.currentTarget.open)}>
      <summary>
        <span><ChartCandlestick size={17} aria-hidden="true"/>{ru ? "Что изменилось на моих рынках?" : "What changed in my markets?"}</span>
        <span>Hyperliquid · 24 {ru ? "ч" : "h"} <ChevronDown size={15} aria-hidden="true"/></span>
      </summary>
      {marketBriefOpen && <Suspense fallback={<p className="ve-market-brief-loading" role="status">{ru ? "Загрузка снимка…" : "Loading market snapshot…"}</p>}>
        <VetoAccountMarketBrief symbols={favoriteSymbols} ru={ru}/>
      </Suspense>}
    </details>}
  </section>;
}
