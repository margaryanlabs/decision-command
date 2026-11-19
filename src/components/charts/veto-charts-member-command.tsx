import { ArrowUpRight, ChartCandlestick, ShieldCheck } from "lucide-react";
import { chartLinkForSavedMarket, chartLinkForSavedWatch } from "@/domain/veto-charts-v74-market-links";
import type { ChartsAccountTab } from "@/domain/veto-charts-account-route";
import "./veto-platform.css";

type Props = {
  ru: boolean;
  identity: string | null;
  plan: string;
  activeUntil: string | null;
  helix: boolean;
  lastSymbol: string | null;
  lastInterval: string | null;
  favoriteCount: number;
  onSection: (section: ChartsAccountTab) => void;
};

export function VetoChartsMemberCommand({ ru, identity, plan, activeUntil, helix, lastSymbol, lastInterval, favoriteCount, onSection }: Props) {
  const marketHref = lastSymbol ? chartLinkForSavedMarket(lastSymbol) : null;
  const exactHref = lastSymbol && lastInterval ? chartLinkForSavedWatch(lastSymbol, lastInterval) : null;
  const resume = marketHref && lastSymbol ? (exactHref && lastInterval ? lastSymbol + " · " + lastInterval.toUpperCase() : lastSymbol) : null;
  const expiryDate = activeUntil ? new Date(activeUntil) : null;
  const expiry = expiryDate && Number.isFinite(expiryDate.getTime())
    ? new Intl.DateTimeFormat(ru ? "ru-RU" : "en-US", { dateStyle: "medium", timeZone: "UTC" }).format(expiryDate) : null;
  const actions = [
    { id: "exchange", text: ru ? "Биржи и разрешения" : "Exchanges & permissions" },
    { id: "risk", text: ru ? "Профиль риска" : "Risk profile" },
    { id: "journal", text: ru ? "Решения и журнал" : "Decisions & journal" },
    { id: "watch", text: ru ? "Наблюдения и уведомления" : "Watch & notifications" },
  ] as const;

  return <section className="vi-workspace vi-member" data-veto-member-command aria-label="VETO Command Center">
    <header className="vi-heading vi-product-masthead vi-product-masthead--member">
      <div>
        <h1>VETO Command Center</h1>
        {identity && <div className="vi-state"><ShieldCheck size={14}/>{identity}</div>}
      </div>
    </header>
    <div className="vi-panel vi-member-resume">
      <div className="vi-section-heading">
        <div><span className="vi-eyebrow">{resume ? (ru ? "Продолжить работу" : "Resume analysis") : (ru ? "Рыночный терминал" : "Market terminal")}</span>
          <h2>{resume ?? (ru ? "Выберите рынок" : "Choose a market")}</h2></div>
        <a className="vi-action" href={exactHref ?? marketHref ?? "/veto-charts"}>
          {ru ? "Открыть график" : "Open chart"} <ChartCandlestick size={17}/>
        </a>
      </div>
      <div className="vi-actions">{actions.map(({id, text}) =>
        <button className="vi-action" key={id} type="button" onClick={() => onSection(id)}>{text} <ArrowUpRight size={14}/></button>)}</div>
    </div>
    <div className="vi-grid">
      <button className="vi-panel vi-metric vi-member-metric" type="button" onClick={() => onSection("membership")}>
        <span>{ru ? "Тариф" : "Membership"}</span><strong>{plan}</strong>
        {expiry && <span>{(ru ? "До " : "Until ") + expiry + " UTC"}</span>}
      </button>
      <a className="vi-panel vi-metric vi-member-metric" href="/helix-private">
        <span>HELIX Private</span><strong>{helix ? (ru ? "Доступ подтверждён" : "Verified access") : (ru ? "Членство отдельно" : "Separate membership")}</strong>
      </a>
      <a className="vi-panel vi-metric vi-member-metric" href="/account?view=bots&mode=live">
        <span>Live Trading</span><strong>{ru ? "Исполнение отключено" : "Execution disabled"}</strong>
      </a>
      <button className="vi-panel vi-metric vi-member-metric" type="button" onClick={() => onSection("watchlist")}>
        <span>{ru ? "Сохранённые рынки" : "Saved markets"}</span>
        <strong>{favoriteCount || (ru ? "Добавить рынок" : "Add a market")}</strong>
      </button>
    </div>
  </section>;
}
