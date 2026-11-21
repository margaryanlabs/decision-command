import { ArrowUpRight, Bookmark, ChartCandlestick, CreditCard, ShieldCheck } from "lucide-react";
import type { ReactNode } from "react";
import { chartLinkForSavedMarket, chartLinkForSavedWatch } from "@/domain/veto-charts-v74-market-links";
import type { ChartsAccountTab } from "@/domain/veto-charts-account-route";
import "./veto-platform.css";
import "./veto-member-experience.css";

type Props = {
  ru: boolean;
  displayName: string;
  plan: string | null;
  activeUntil: string | null;
  helix: boolean;
  lastSymbol: string | null;
  lastInterval: string | null;
  favoriteCount: number;
  onSection: (section: ChartsAccountTab) => void;
  children: ReactNode;
};

export function VetoChartsMemberCommand({
  ru, displayName, plan, activeUntil, helix, lastSymbol, lastInterval, favoriteCount, onSection, children,
}: Props) {
  const marketHref = lastSymbol ? chartLinkForSavedMarket(lastSymbol) : null;
  const exactHref = lastSymbol && lastInterval ? chartLinkForSavedWatch(lastSymbol, lastInterval) : null;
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
      <a className="ve-account-link" href="/helix-private">
        <ShieldCheck size={17} aria-hidden="true"/>
        <span>
          <span>HELIX Private</span>
          <strong>{helix ? (ru ? "Доступ подтверждён" : "Verified access") : (ru ? "Отдельная подписка" : "Separate membership")}</strong>
        </span>
        <ArrowUpRight size={15} aria-hidden="true"/>
      </a>
      <button className="ve-account-link" type="button" onClick={() => onSection("watchlist")}>
        <Bookmark size={17} aria-hidden="true"/>
        <span>
          <span>{ru ? "Сохранённые рынки" : "Saved markets"}</span>
          <strong>{favoriteCount ? favorites : (ru ? "Добавить рынок" : "Add a market")}</strong>
        </span>
        <ArrowUpRight size={15} aria-hidden="true"/>
      </button>
    </div>
  </section>;
}
