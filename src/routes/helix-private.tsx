import {SynapseEntry,synapseContext} from "@/components/ai/veto-synapse";
import { VetoProductArt } from "@/components/charts/veto-product-art";
import { lazy, Suspense } from "react";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { Activity, ArrowUpRight, BarChart3, BrainCircuit, Compass, LayoutDashboard, Settings2, Shield, Wallet } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { localizedPublicHref } from "@/lib/veto-charts-public-seo";
import { VetoHelixVenues, VetoLiveWorkspace } from "@/components/charts/veto-execution-workspace";
import { VetoLiveBotControls } from "@/components/charts/veto-live-bot-controls";
import { HELIX_MEMBERSHIP_PROPOSAL } from "@/domain/veto-helix-catalog";
import { HelixResearchScale, HelixResearchEvidence } from "@/components/charts/veto-helix-research-evidence";
import { VetoHelixMarketUniverse } from "@/components/charts/veto-helix-market-universe";

const Ledger = lazy(() => import("@/components/charts/veto-helix-command-center").then(m => ({ default: m.VetoHelixCommandCenter })));
const RiskMandate = lazy(() => import("@/components/charts/veto-helix-risk-mandate").then(m => ({ default: m.VetoHelixRiskMandate })));

const sections = [
  { id: "overview", en: "Overview", ru: "Обзор", icon: LayoutDashboard },
  { id: "intelligence", en: "Intelligence Engine", ru: "Аналитический движок", icon: BrainCircuit },
  { id: "exchanges", en: "Exchanges", ru: "Биржи", icon: Wallet },
  { id: "markets", en: "Markets", ru: "Рынки", icon: Compass },
  { id: "risk", en: "Risk Mandate", ru: "Risk Mandate", icon: Shield },
  { id: "positions", en: "Positions & Orders", ru: "Позиции и ордера", icon: Activity },
  { id: "performance", en: "Performance", ru: "Результаты", icon: BarChart3 },
  { id: "settings", en: "Settings & Security", ru: "Настройки и безопасность", icon: Settings2 },
] as const;

type Section = typeof sections[number]["id"];
type Mode = "paper" | "live";
type Search = { view?: Section | undefined; mode?: Mode | undefined };

export const Route = createFileRoute("/helix-private")({
  beforeLoad: () => {
    if (import.meta.env["VITE_VETO_CHARTS_PRODUCT_SITE"] !== "true") throw notFound();
  },
  validateSearch: (search): Search => ({
    view: sections.find(section => section.id === search["view"])?.id,
    mode: search["mode"] === "live" || search["mode"] === "paper" ? search["mode"] : undefined,
  }),
  head: () => import.meta.env["VITE_VETO_CHARTS_PRODUCT_SITE"] === "true" ? {} : ({ meta: [
    { title: "HELIX Private Command Center | VETO Intelligence" },
    { name: "description", content: "Private trading intelligence, risk mandate and execution readiness for HELIX." },
  ] }),
  component: HelixPrivatePage,
});

function HelixPrivatePage() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const { view = "overview", mode = "live" } = Route.useSearch();
  const navigate = Route.useNavigate();
  const live = mode === "live";
  const ledgerView = view === "overview" || view === "intelligence" || view === "positions" || view === "performance";
  // Older links to individual Live panels still resolve to the readiness surface.
  const activeSection = live && (view === "intelligence" || view === "performance") ? "overview" : view;
  const section = sections.find(item => item.id === activeSection);
  const visibleSections = live ? sections.filter(item => ["overview", "exchanges", "markets", "risk", "positions", "settings"].includes(item.id)) : sections;
  return <main className="vi-workspace vi-page" data-veto-helix-workspace>
    <div className="vi-container">
      <header className="vi-heading vi-helix-hero vi-product-masthead vi-product-masthead--helix vi-compact-heading">
        <div>
          <h1>HELIX Private</h1>
          <p>{ru ? "Интеллектуальная торговая аналитика, подключение бирж и мандат риска. Готовность LIVE отображается отдельно." : "Intelligent trading research, exchange connectivity and risk mandates. Live readiness is shown separately."}</p>
          <div className="vi-actions">
            <a className="vi-action" href="/billing?plan=HELIX">{ru ? "Членство HELIX" : "HELIX membership"} <ArrowUpRight size={15}/></a>
            <span className="vi-state">${HELIX_MEMBERSHIP_PROPOSAL.monthlyUsd} / {ru ? "мес." : "month"}</span>
          </div>
        </div>
        <VetoProductArt kind="helix"/>
      </header>
      <div className="vi-helix-operational">
        <div className="vi-mode vi-mode-inline vi-helix-mode" role="group" aria-label={ru ? "Режим HELIX" : "HELIX mode"}>
          <button type="button" className="vi-action" aria-pressed={!live}
            onClick={() => void navigate({ search: { view: view === "overview" ? undefined : view, mode: "paper" } })}>{ru ? "Тестирование" : "Strategy Test"}</button>
          <button type="button" className="vi-action" data-mode="preview" aria-pressed={live}
            onClick={() => void navigate({ search: { view: activeSection === "overview" ? undefined : activeSection, mode: "live" } })}>{ru ? "Live Trading" : "Live Trading"}</button>
        </div>
        <div className="vi-helix-mode-status" role="status">
          <strong>{live ? (ru ? "Live · проверка допуска" : "Live · authorization checks") :
            (ru ? "Симуляция · виртуальный капитал" : "Simulation · virtual capital")}</strong>
          <span>{live ? (ru ? "Проверка готовности Live" : "Live readiness checks") :
            (ru ? "Сделки на биржу не отправляются" : "No orders sent to an exchange")}</span>
        </div>
      </div>
      <div className="vi-layout">
        <nav className="vi-side" aria-label={ru ? "Разделы HELIX" : "HELIX sections"}>
          {visibleSections.map(({ id, icon: Icon, en, ru: label }) =>
            <Link to="/helix-private" search={{ view: id === "overview" ? undefined : id, mode }}
              key={id} activeOptions={{ exact: true }} aria-current={id === activeSection ? "page" : undefined}>
              <Icon size={16}/>{live && id === "overview" ? (ru ? "Готовность" : "Readiness") : ru ? label : en}
            </Link>)}
        </nav>
        <div className="vi-tabs-page">
          {!(live && ledgerView) && <div className="vi-section-heading"><h2>{ru ? section?.ru : section?.en}</h2></div>}
          {live && ledgerView && <SynapseEntry context={synapseContext(ru,"BTC","4h",mode)} label={ru?"Спросить VETO AI":"Ask VETO AI"}/>}
          <Suspense fallback={<p role="status">{ru ? "Загрузка данных HELIX…" : "Loading HELIX data…"}</p>}>
            {ledgerView && (live ? <VetoLiveWorkspace ru={ru} helix positionsOnly={view === "positions"}/>
              : <Ledger ru={ru} view={view}/>)}
            {view === "exchanges" && <VetoHelixVenues ru={ru}/>}
            {view === "markets" && <VetoHelixMarketUniverse ru={ru}/>}
            {view === "risk" && (live ? <VetoLiveBotControls ru={ru} helix/> : <RiskMandate ru={ru}/>)}
            {view === "settings" && <section className="vi-panel">
              <h3>{ru ? "Доступ и параметры" : "Access and preferences"}</h3>
              <p>{ru ? "Управляйте сессией и языком в кабинете. История симуляции доступна в HELIX Intelligence." :
                "Manage your session and language in Account. Simulated activity is available in HELIX Intelligence."}</p>
              <div className="vi-actions">
                <a className="vi-action" href="/account?view=profile">{ru ? "Доступ и профиль" : "Account & session"}</a>
                <a className="vi-action" href={localizedPublicHref("/support?article=helix-access", ru ? "ru" : "en")}>{ru ? "Помощь с HELIX" : "HELIX help"}</a>
                <a className="vi-action" href="/account?view=watch">{ru ? "Уведомления" : "Notifications"}</a>
                <Link className="vi-action" to="/helix-private" search={{ view: "exchanges", mode: live ? "live" : undefined }}>{ru ? "Настройки бирж" : "Exchange settings"}</Link>
              </div>
            </section>}
          </Suspense>
          {view === "intelligence" && <div className="vi-panel"><HelixResearchScale ru={ru}/><HelixResearchEvidence ru={ru}/></div>}
        </div>
      </div>
    </div>
  </main>;
}
