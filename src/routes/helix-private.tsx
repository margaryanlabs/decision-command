import {SynapseEntry,synapseContext} from "@/components/ai/veto-synapse";
import { VetoProductArt } from "@/components/charts/veto-product-art";
import { VetoHelixLayerArt } from "@/components/charts/veto-helix-visual-art-v246";
import { lazy, Suspense } from "react";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { Activity, ArrowUpRight, BarChart3, BookOpen, BrainCircuit, Compass, LayoutDashboard, Settings2, Shield, Wallet } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { localizedPublicHref } from "@/lib/veto-charts-public-seo";
import { VetoHelixVenues, VetoLiveWorkspace } from "@/components/charts/veto-execution-workspace";
import { VetoLiveBotControls } from "@/components/charts/veto-live-bot-controls";
import { HelixMembershipProvider, VetoHelixMemberJourney } from "@/components/charts/veto-helix-member-journey-v241";
import { HelixResearchScale, HelixResearchEvidence } from "@/components/charts/veto-helix-research-evidence";
import { VetoHelixMarketUniverse } from "@/components/charts/veto-helix-market-universe";
import "@/components/charts/veto-helix-command-v240.css";
import "@/components/charts/veto-helix-v246-approved.css";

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
  { id: "explore", en: "Discover HELIX", ru: "О HELIX", icon: BookOpen },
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
  const visibleSections = live ? sections.filter(item => ["overview", "exchanges", "markets", "risk", "positions", "settings", "explore"].includes(item.id)) : sections;
  return <main className="vi-workspace vi-page" data-veto-helix-workspace data-helix-visual-v246>
    <div className="vi-container">
      <HelixMembershipProvider>
      {live && view !== "explore" && <header className="vi-heading vi-helix-hero vi-product-masthead vi-product-masthead--helix vi-compact-heading">
        <div>
          <span className="vhx-eyebrow">VETO / PRIVATE TRADING INTELLIGENCE</span>
          <h1>HELIX Private</h1>
          <p>{ru
            ? "Интеллект в каждом решении. Контроль в каждой сделке. Рыночный контекст, проверка гипотез, исполнение через подключённые биржи и дисциплина риска."
            : "Intelligence behind every decision. Control behind every trade. Market context, challenged hypotheses, connected execution and disciplined risk."}</p>
          <div className="vi-actions">
            <Link className="vhx-primary" to="/helix-private" search={{ view: "explore", mode: "live" }}>
              {ru ? "Как работает HELIX" : "Discover HELIX"} <ArrowUpRight size={15} aria-hidden="true"/>
            </Link>
            <VetoHelixMemberJourney ru={ru} placement="hero"/>
          </div>
        </div>
        <VetoProductArt kind="helix"/>
      </header>}
      {view === "explore" ? <HelixDiscover ru={ru}/> : <>
      <div className="vi-helix-operational">
        <div className="vi-mode vi-mode-inline vi-helix-mode" data-active-mode={mode} role="group" aria-label={ru ? "Режим HELIX" : "HELIX mode"}>
          <button type="button" className="vi-action" data-mode="preview" aria-pressed={live}
            onClick={() => void navigate({ search: { view: activeSection === "overview" ? undefined : activeSection, mode: "live" } })}>Live Trading</button>
          <button type="button" className="vi-action" aria-pressed={!live}
            onClick={() => void navigate({ search: { view: view === "overview" ? undefined : view, mode: "paper" } })}>{ru ? "Тестирование" : "Paper Trading"}</button>
        </div>
        <div className="vi-helix-mode-status" role="status">
          <strong>{live ? (ru ? "Реальная торговля" : "Live trading workspace") :
            (ru ? "Исследовательский режим" : "Research workspace")}</strong>
          <span>{live ? (ru ? "Доступ и статус биржи проверяются для вашего счёта" : "Exchange access and status are checked for your account") :
            (ru ? "Виртуальный капитал. Ордера на биржу не отправляются" : "Virtual capital. No orders are sent to an exchange")}</span>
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
          {live && view === "overview" && <VetoHelixMemberJourney ru={ru} placement="overview"/>}
          {live && view === "overview" && <section className="vhx-entry" aria-label={ru ? "Начало работы с HELIX" : "HELIX getting started"}>
            <div>
              <span className="vhx-eyebrow">HELIX / COMMAND</span>
              <h2>{ru ? "Ваш торговый центр" : "Your trading command"}</h2>
              <p>{ru ? "Проверка подключения, управление риском и журнал сделок." : "Account connectivity, risk controls and execution records."}</p>
            </div>
            <Link className="vhx-quicklink" to="/helix-private" search={{ view: "exchanges", mode: "live" }}>
              <Wallet size={16} aria-hidden="true"/>{ru ? "Подключить биржу" : "Connect exchange"}
            </Link>
            <Link className="vhx-quicklink" to="/helix-private" search={{ view: "risk", mode: "live" }}>
              <Shield size={16} aria-hidden="true"/>{ru ? "Управлять риском" : "Risk controls"}
            </Link>
            <Link className="vhx-quicklink" to="/helix-private" search={{ view: "positions", mode: "live" }}>
              <Activity size={16} aria-hidden="true"/>{ru ? "Позиции и ордера" : "Positions & orders"}
            </Link>
          </section>}
          {!(live && ledgerView) && <div className="vi-section-heading"><h2>{ru ? section?.ru : section?.en}</h2></div>}
          {live && ledgerView && <SynapseEntry context={synapseContext(ru,"BTC","4h",mode)} label={ru?"Спросить VETO AI":"Ask VETO AI"}/>}
          <Suspense fallback={<p role="status">{ru ? "Загрузка данных HELIX…" : "Loading HELIX data…"}</p>}>
            {ledgerView && (live ? <VetoLiveWorkspace ru={ru} helix positionsOnly={view === "positions"}/>
              : <Ledger ru={ru} view={view}/>)}
            {view === "exchanges" && <VetoHelixVenues ru={ru}/>}
            {view === "markets" && <VetoHelixMarketUniverse ru={ru}/>}
            {view === "risk" && (live ? <VetoLiveBotControls ru={ru} helix focusRisk/> : <RiskMandate ru={ru}/>)}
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
        </div>
      </div>
      </>}
      </HelixMembershipProvider>
    </div>
  </main>;
}


/** The two approved screens are intentionally separate:
 * research evidence lives ONLY in Discover; Paper is an owner-scoped ledger.
 * Live controls, exchange access, membership and payment gates stay unchanged.
 */
function HelixDiscover({ru}:{ru:boolean}) {
  return <div className="vhx-discovery vh246-discovery" data-helix-discover>
    <nav className="vh246-discovery-actions" aria-label={ru?"Навигация по HELIX":"HELIX research navigation"}>
      <a className="vhx-primary" href="#vh246-process">
        {ru?"Как работает HELIX":"How HELIX works"} <ArrowUpRight size={15} aria-hidden="true"/>
      </a>
      <span className="vh246-price">$149 / {ru?"месяц":"month"}</span>
    </nav>
    <section className="vhx-research" aria-label={ru?"Исследовательский контур VETO":"VETO research"}>
      <HelixResearchScale ru={ru}/>
      <div className="vh246-decision-context">
        <span className="vhx-eyebrow">HELIX / THE DECISION SYSTEM</span>
        <p>{ru?"Наблюдение → проверка → решение → риск-контроль. Каждое звено подтверждается собственным источником."
          :"Observe → challenge → decide → govern risk. Each stage has its own evidence source."}</p>
      </div>
      <HelixResearchEvidence ru={ru}/>
    </section>
    <section className="vhx-discovery-grid vh246-research-next">
      <VetoHelixLayerArt small/>
      <div>
        <span className="vhx-eyebrow">HELIX / CONNECTED EXECUTION</span>
        <h3>{ru?"Исследовать рынки":"Explore markets"}</h3>
        <p>{ru
          ?"Каталог инструментов, рыночный контекст и сценарии исследований. Реальная торговля доступна только при проверке конкретного подключения."
          :"Discover markets, instruments and research scenarios. Live orders remain subject to account-specific server permission."}</p>
      </div>
      <Link className="vhx-secondary" to="/helix-private" search={{view:"markets",mode:"live"}} aria-label={ru?"Исследовать рынки":"Explore markets"}>
        <ArrowUpRight size={19} aria-hidden="true"/>
      </Link>
    </section>
    <VetoHelixMemberJourney ru={ru} placement="discover"/>
  </div>;
}
