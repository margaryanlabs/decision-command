import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowUpRight, DatabaseZap, Gauge, ShieldCheck, TrendingUp } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { MyVetoNav } from "@/components/account/my-veto-nav";
import { WorkspaceWayfinder } from "@/components/shared/workspace-wayfinder";
import { ConsolidatedPortfolio } from "@/components/portfolio/consolidated-portfolio";
import { PortfolioObservationBanner } from "@/components/portfolio/portfolio-observation-banner";
import { UnobservedPortfolio } from "@/components/portfolio/unobserved-portfolio";
import { useConsolidatedAccounts } from "@/data/account/use-consolidated-accounts";
import { chartsProductSite } from "@/lib/veto-charts-public-seo";
import { PortfolioLedger } from "@/components/portfolio/portfolio-ledger";
import "@/portfolio-workspace.css";

export const Route = createFileRoute("/_shell/portfolio")({
  head: () => ({ meta: [
    { title: "Portfolio — VETO" },
    { name: "description", content: "Portfolio intelligence and capital-governance context feeding VETO decisions, risk gates and execution authority." },
    { property: "og:title", content: "Portfolio — VETO" },
  ]}),
  component: () => chartsProductSite ? <PortfolioLedger overview /> : <PortfolioWorkspace />,
});

function PortfolioWorkspace() {
  const observed = useConsolidatedAccounts();
  const { locale } = useI18n();
  const ru = locale === "ru";
  const hasAccounts = observed.accounts.length > 0;
  const status = observed.portfolioEvidenceStatus;
  const sourceLabel = status === "FRESH" ? (ru ? "Свежие данные" : "Fresh evidence")
    : status === "REFRESHING" ? (ru ? "Обновление источников" : "Refreshing sources")
    : status === "DEGRADED" ? (ru ? "Частично подтверждено" : "Partially verified")
    : status === "STALE" ? (ru ? "Устаревший снимок" : "Last-known snapshot")
    : (ru ? "Данные недоступны" : "No verified account data");
  return (
    <div className="veto-portfolio-workspace space-y-4">
      <MyVetoNav />
      <WorkspaceWayfinder workspace="portfolio" />
      <header className="veto-terminal-intro veto-terminal-intro--portfolio">
        <div className="veto-terminal-intro__copy">
          <span className="veto-terminal-intro__eyebrow"><ShieldCheck size={15} aria-hidden="true"/> VETO / CAPITAL CONTEXT</span>
          <div className="veto-terminal-intro__heading">
            {ru ? "Ваш капитал. Ваши ограничения риска." : "Your capital. Your risk boundaries."}
          </div>
          <p>
            {ru
              ? "Портфель отражает только подключённые и проверенные источники. Без read-only подключения рыночные показатели не выдаются за ваш баланс или P&L."
              : "Portfolio figures reflect only connected, verified sources. Without a read-only connection, market observations are never presented as your balance or P&L."}
          </p>
        </div>
        <nav className="veto-terminal-intro__links" aria-label={ru ? "Действия с портфелем" : "Portfolio actions"}>
          <Link to="/connections" className="veto-terminal-intro__action">
            {ru ? "Источники данных" : "Data connections"}<ArrowUpRight size={15} aria-hidden="true"/>
          </Link>
          <Link to="/risk" className="veto-terminal-intro__action veto-terminal-intro__action--secondary">
            {ru ? "Проверка риска" : "Risk review"}<ArrowUpRight size={15} aria-hidden="true"/>
          </Link>
        </nav>
      </header>
      <div className="veto-finance-source-strip" role="status" data-state={status}>
        <span className="veto-finance-source-strip__identity"><DatabaseZap size={16} aria-hidden="true" /> {ru ? "СОСТОЯНИЕ ИСТОЧНИКОВ" : "EVIDENCE STATE"}</span>
        <strong>{sourceLabel}</strong>
        <span className="veto-finance-source-strip__counts">
          {ru ? "Свежих" : "Fresh"} <b>{observed.freshSources}</b>
          <i aria-hidden="true">·</i> {ru ? "Устаревших" : "Stale"} <b>{observed.staleSources}</b>
        </span>
      </div>
      <PortfolioObservationBanner />
      <nav className="veto-finance-nav" aria-label={ru ? "Разделы портфеля" : "Portfolio workspaces"}>
        {hasAccounts ? (
          <>
            <a href="#veto-portfolio-overview"><span>01</span>{ru ? "Капитал" : "Capital"}</a>
            <a href="#veto-portfolio-exposure"><span>02</span>{ru ? "Экспозиция" : "Exposure"}</a>
            <a href="#veto-portfolio-venues"><span>03</span>{ru ? "Площадки" : "Venues"}</a>
            <a href="#veto-portfolio-positions"><span>04</span>{ru ? "Позиции" : "Positions"}</a>
          </>
        ) : (
          <Link to="/connections"><span><DatabaseZap size={15} /></span>{ru ? "Подключить счёт" : "Connect account"}</Link>
        )}
        <Link to="/portfolio-scenarios">{ru ? "Сценарии портфеля" : "What-if scenarios"}</Link>
        <Link to="/analytics"><span><TrendingUp size={15} /></span>{ru ? "История результатов" : "Outcomes"}</Link>
        <Link to="/risk"><span><Gauge size={15} /></span>Risk Gate</Link>
      </nav>
      {hasAccounts ? <ConsolidatedPortfolio /> : <UnobservedPortfolio />}
    </div>
  );
}
