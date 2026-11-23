import {SynapseEntry,synapseContext} from "@/components/ai/veto-synapse";
import { VetoProductArt } from "@/components/charts/veto-product-art";
import { lazy, Suspense } from "react";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { Activity, ArrowUpRight, BarChart3, BookOpen, BrainCircuit, Compass, LayoutDashboard, Settings2, Shield, Wallet } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { localizedPublicHref } from "@/lib/veto-charts-public-seo";
import { VetoHelixVenues, VetoLiveWorkspace } from "@/components/charts/veto-execution-workspace";
import { VetoLiveBotControls } from "@/components/charts/veto-live-bot-controls";
import { HELIX_MEMBERSHIP_PROPOSAL } from "@/domain/veto-helix-catalog";
import { HelixResearchScale, HelixResearchEvidence } from "@/components/charts/veto-helix-research-evidence";
import { VetoHelixMarketUniverse } from "@/components/charts/veto-helix-market-universe";
import "@/components/charts/veto-helix-command-v240.css";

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
  return <main className="vi-workspace vi-page" data-veto-helix-workspace>
    <div className="vi-container">
      <header className="vi-heading vi-helix-hero vi-product-masthead vi-product-masthead--helix vi-compact-heading">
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
            <a className="vhx-secondary" href="/account?view=membership">
              {ru ? "Моя подписка" : "My membership"}
            </a>
            <span className="vi-state">${HELIX_MEMBERSHIP_PROPOSAL.monthlyUsd} / {ru ? "мес." : "month"}</span>
          </div>
        </div>
        <VetoProductArt kind="helix"/>
      </header>
      {view === "explore" ? <HelixDiscover ru={ru}/> : <>
      <div className="vi-helix-operational">
        <div className="vi-mode vi-mode-inline vi-helix-mode" role="group" aria-label={ru ? "Режим HELIX" : "HELIX mode"}>
          <button type="button" className="vi-action" data-mode="preview" aria-pressed={live}
            onClick={() => void navigate({ search: { view: activeSection === "overview" ? undefined : activeSection, mode: "live" } })}>Live Trading</button>
          <button type="button" className="vi-action" aria-pressed={!live}
            onClick={() => void navigate({ search: { view: view === "overview" ? undefined : view, mode: "paper" } })}>{ru ? "Исследования / Demo" : "Research / Demo"}</button>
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
      </>}
    </div>
  </main>;
}


/** Public-facing explanation inside HELIX. The restored operational cockpit
 * remains reachable by default: this is not a paid entitlement or trade gate. */
function HelixDiscover({ru}:{ru:boolean}) {
  const phases = ru ? [
    ["Наблюдать", "Рынки, режимы, волатильность и структура"],
    ["Исследовать", "Гипотезы и исторические исследования"],
    ["Проверять", "Контраргументы, издержки и качество данных"],
    ["Решать", "LONG / SHORT / WAIT с основаниями"],
    ["Контролировать", "Мандат риска и разрешённое исполнение"],
  ] : [
    ["Observe", "Markets, regimes, volatility and structure"],
    ["Research", "Hypotheses and historical studies"],
    ["Challenge", "Counter-evidence, costs and source quality"],
    ["Decide", "Reasoned LONG / SHORT / WAIT"],
    ["Control", "Risk mandate and authorized execution"],
  ];
  return <div className="vhx-discovery" data-helix-discover>
    <section className="vhx-discovery-lead" aria-labelledby="vhx-discover-title">
      <span className="vhx-eyebrow">HELIX / THE DECISION SYSTEM</span>
      <h2 id="vhx-discover-title">{ru ? "Не просто сигналы. Система торговых решений." :
        "Beyond signals. A disciplined trading system."}</h2>
      <p>{ru
        ? "HELIX объединяет наблюдения за рынком, исследования, проверку альтернативных сценариев и контроль риска. При наличии разрешённого доступа система может работать с настоящими биржевыми ордерами; история исследований и результаты исполнения учитываются отдельно."
        : "HELIX connects market observations, research, alternative-scenario challenges and risk controls. Authorized exchange execution is account-specific. Research history and real execution results remain separate."}</p>
      <div className="vhx-discovery-flow" aria-label={ru ? "Процесс принятия решения" : "Decision process"}>
        {phases.map(([title,description],index)=><div key={title}>
          <strong>0{index+1}</strong><b>{title}</b><span>{description}</span>
        </div>)}
      </div>
    </section>
    <section className="vhx-research" aria-label={ru ? "Результаты исследований" : "Research evidence"}>
      <HelixResearchScale ru={ru}/>
      <HelixResearchEvidence ru={ru}/>
    </section>
    <section className="vhx-discovery-grid">
      <span className="vhx-eyebrow">HELIX / CONNECTED EXECUTION</span>
      <h3>{ru ? "Один центр. Разные торговые рынки." : "One command center. Different market types."}</h3>
      <p>{ru
        ? "Подключения к биржам, спот, бессрочные контракты, настройки стратегий, сделки и результаты собраны в отдельных рабочих областях. Наличие инструмента в каталоге не гарантирует разрешение на его торговлю: возможности определяются конкретным подключением и проверкой сервера."
        : "Exchange connections, spot and perpetual markets, strategy controls, positions and execution history belong to dedicated workspaces. Market listings alone do not grant trading access; capabilities depend on the verified account and server."}</p>
      <Link className="vhx-secondary" to="/helix-private" search={{ view: "markets", mode: "live" }}>
        {ru ? "Исследовать рынки" : "Explore supported markets"} <ArrowUpRight size={14} aria-hidden="true"/>
      </Link>
    </section>
    <section className="vhx-discovery-access">
      <div>
        <span className="vhx-eyebrow">HELIX / PRIVATE MEMBERSHIP</span>
        <strong>${HELIX_MEMBERSHIP_PROPOSAL.monthlyUsd} / {ru ? "месяц" : "month"}</strong>
        <p>{ru
          ? "Участие в HELIX открывает закрытые функции продукта при подтверждённом доступе. Отдельные разрешения бирж и торговый мандат необходимы для реальных ордеров."
          : "Membership provides access to private capabilities when verified. Exchange-specific permissions and a trading mandate are separately required for live orders."}</p>
        <div className="vi-actions">
          <a className="vhx-primary" href="/billing?plan=HELIX">
            {ru ? "Условия подписки" : "Membership details"} <ArrowUpRight size={14} aria-hidden="true"/>
          </a>
          <Link className="vhx-secondary" to="/helix-private" search={{ view: undefined, mode: "live" }}>
            {ru ? "Открыть торговый центр" : "Open Command Center"}
          </Link>
        </div>
      </div>
    </section>
  </div>;
}
