import {SynapseEntry,synapseContext} from "@/components/ai/veto-synapse";
import { VetoProductArt } from "@/components/charts/veto-product-art";
import { lazy, Suspense } from "react";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { Activity, ArrowUpRight, BarChart3, BrainCircuit, LayoutDashboard, Settings2, Shield, Wallet } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { VetoHelixVenues, VetoLiveWorkspace } from "@/components/charts/veto-execution-workspace";
import { HELIX_MEMBERSHIP_PROPOSAL } from "@/domain/veto-helix-catalog";

const Ledger = lazy(() => import("@/components/charts/veto-helix-command-center").then(m => ({ default: m.VetoHelixCommandCenter })));
const RiskMandate = lazy(() => import("@/components/charts/veto-helix-risk-mandate").then(m => ({ default: m.VetoHelixRiskMandate })));

const sections = [
  { id: "overview", en: "Overview", ru: "Обзор", icon: LayoutDashboard },
  { id: "intelligence", en: "Intelligence Engine", ru: "Аналитический движок", icon: BrainCircuit },
  { id: "exchanges", en: "Exchanges", ru: "Биржи", icon: Wallet },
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
    mode: search["mode"] === "live" ? "live" : undefined,
  }),
  head: () => ({ meta: [
    { title: "HELIX Private Command Center | VETO Intelligence" },
    { name: "description", content: "Private trading intelligence, risk mandate and execution readiness for HELIX." },
  ] }),
  component: HelixPrivatePage,
});

function HelixPrivatePage() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const { view = "overview", mode = "paper" } = Route.useSearch();
  const navigate = Route.useNavigate();
  const live = mode === "live";
  const ledgerView = view === "overview" || view === "intelligence" || view === "positions" || view === "performance";
  const section = sections.find(item => item.id === view);
  return <main className="vi-workspace vi-page" data-veto-helix-workspace>
    <div className="vi-container">
      <header className="vi-heading vi-helix-hero vi-product-masthead vi-product-masthead--helix">
        <div>
          <span className="vi-eyebrow">{ru ? "Кабинет торгового бота" : "Trading bot command center"}</span>
          <h1>HELIX Private</h1>
          <p>{ru ? "Интеллектуальный торговый бот с анализом рынка, Risk Mandate и отдельным контролем исполнения." :
            "An intelligent trading bot with market analysis, a Risk Mandate and dedicated execution controls."}</p>
          <div className="vi-actions">
            <a className="vi-action" href="/pricing#vc-money-helix-title">{ru ? "Членство HELIX" : "HELIX membership"} <ArrowUpRight size={15}/></a>
            <span className="vi-state">${HELIX_MEMBERSHIP_PROPOSAL.monthlyUsd} / {ru ? "мес." : "month"}</span>
          </div>
        </div>
        <VetoProductArt kind="helix"/>
      </header>
      <div className="vi-layout">
        <nav className="vi-side" aria-label={ru ? "Разделы HELIX" : "HELIX sections"}>
          {sections.map(({ id, icon: Icon, en, ru: label }) =>
            <Link to="/helix-private" search={{ view: id === "overview" ? undefined : id, mode: live ? "live" : undefined }}
              key={id} aria-current={id === view ? "page" : undefined}><Icon size={16}/>{ru ? label : en}</Link>)}
        </nav>
        <div className="vi-tabs-page">
          <div className="vi-section-heading"><h2>{ru ? section?.ru : section?.en}</h2>
            {live && <SynapseEntry context={synapseContext(ru,"BTC","4h",mode)} label={ru?"Спросить VETO AI":"Ask VETO AI"}/>}
            <div className="vi-mode vi-mode-inline" role="group" aria-label={ru ? "Режим HELIX" : "HELIX mode"}>
              <button type="button" className="vi-action" aria-pressed={!live}
                onClick={() => void navigate({ search: { view } })}>Paper</button>
              <button type="button" className="vi-action" aria-pressed={live}
                onClick={() => void navigate({ search: { view, mode: "live" } })}>Live</button>
            </div>
          </div>
          <Suspense fallback={<p role="status">{ru ? "Загрузка данных HELIX…" : "Loading HELIX data…"}</p>}>
            {ledgerView && (live ? <VetoLiveWorkspace ru={ru} helix positionsOnly={view === "positions"}/>
              : <Ledger ru={ru} view={view}/>)}
            {view === "exchanges" && <VetoHelixVenues ru={ru}/>}
            {view === "risk" && (live ? <section className="vi-panel">
              <h3>{ru ? "Подтверждение мандата Live" : "Live mandate verification"}</h3>
              <p>{ru ? "Лимиты реального счёта и аварийная остановка ожидают подтверждения сервера." :
                "Real-account limits and emergency stop are awaiting server verification."}</p>
            </section> : <RiskMandate ru={ru}/>)}
            {view === "settings" && <section className="vi-panel">
              <h3>{ru ? "Доступ и параметры" : "Access and preferences"}</h3>
              <p>{ru ? "Управляйте сессией и языком в кабинете. История событий Paper доступна в HELIX Intelligence." :
                "Manage your session and language in Account. Paper activity is available in HELIX Intelligence."}</p>
              <div className="vi-actions">
                <a className="vi-action" href="/account?view=profile">{ru ? "Доступ и профиль" : "Account & session"}</a>
                <a className="vi-action" href="/account?view=watch">{ru ? "Уведомления" : "Notifications"}</a>
                <Link className="vi-action" to="/helix-private" search={{ view: "exchanges", mode: live ? "live" : undefined }}>{ru ? "Настройки бирж" : "Exchange settings"}</Link>
              </div>
            </section>}
          </Suspense>
        </div>
      </div>
    </div>
  </main>;
}
