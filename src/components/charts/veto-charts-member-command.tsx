import { VetoProductArt } from "@/components/charts/veto-product-art";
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
  const expiry = activeUntil ? new Intl.DateTimeFormat(ru ? "ru-RU" : "en-US", { dateStyle: "medium", timeZone: "UTC" })
    .format(new Date(activeUntil)) : null;
  const actions = [
    { id: "exchange", text: ru ? "Биржи и разрешения" : "Exchanges & permissions" },
    { id: "risk", text: ru ? "Профиль риска" : "Risk profile" },
    { id: "journal", text: ru ? "Решения и журнал" : "Decisions & journal" },
    { id: "watch", text: ru ? "Наблюдения и уведомления" : "Watch & notifications" },
  ] as const;

  return <section className="vi-workspace vi-member" data-veto-member-command aria-label="VETO Command Center">
    <header className="vi-heading vi-product-masthead vi-product-masthead--member">
      <div>
        <span className="vi-eyebrow">{ru ? "Личное пространство" : "Personal workspace"}</span>
        <h1>VETO Command Center</h1>
        {identity && <div className="vi-state"><ShieldCheck size={14}/>{identity}</div>}
      </div>
      <VetoProductArt kind="layers"/>
    </header>
    <div className="vi-grid">
      <button className="vi-panel vi-metric vi-member-metric" type="button" onClick={() => onSection("membership")}>
        <span>{ru ? "Тариф" : "Membership"}</span><strong>{plan}</strong>
        <span>{expiry ? (ru ? "До " : "Until ") + expiry + " UTC" : (ru ? "Срок не указан" : "No expiry reported")}</span>
      </button>
      <a className="vi-panel vi-metric vi-member-metric" href="/helix-private">
        <span>HELIX Private</span><strong>{helix ? (ru ? "Доступ подтверждён" : "Verified access") : (ru ? "Членство отдельно" : "Separate membership")}</strong>
      </a>
      <a className="vi-panel vi-metric vi-member-metric" href="/account?view=bots&mode=live">
        <span>Live Trading</span><strong>{ru ? "Исполнение отключено" : "Execution disabled"}</strong>
      </a>
      <button className="vi-panel vi-metric vi-member-metric" type="button" onClick={() => onSection("watchlist")}>
        <span>{ru ? "Сохранённые рынки" : "Saved markets"}</span><strong>{favoriteCount}</strong>
      </button>
    </div>
    <div className="vi-panel">
      <div className="vi-section-heading">
        <div><span className="vi-eyebrow">{ru ? "Последний график" : "Recent chart"}</span>
          <h2>{resume ?? (ru ? "Выберите рынок" : "Choose a market")}</h2></div>
        <a className="vi-action" href={exactHref ?? marketHref ?? "/veto-charts"}>
          {ru ? "Открыть график" : "Open chart"} <ChartCandlestick size={17}/>
        </a>
      </div>
      <div className="vi-actions">{actions.map(({id, text}) =>
        <button className="vi-action" key={id} type="button" onClick={() => onSection(id)}>{text} <ArrowUpRight size={14}/></button>)}</div>
    </div>
  </section>;
}
