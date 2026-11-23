import { VetoProductArt } from "@/components/charts/veto-product-art";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, FlaskConical, LockKeyhole } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { VetoLiveWorkspace } from "@/components/charts/veto-execution-workspace";
import { accountHref, type ChartsBotMode } from "@/domain/veto-charts-account-route";
import { HELIX_BOT_CATALOG } from "@/domain/veto-helix-catalog";

type BotsSearch = { engine?: "helix" | undefined; mode?: ChartsBotMode | undefined };
const vetoStrategies = HELIX_BOT_CATALOG.filter((bot) => bot.category === "STANDARD_PAPER");

export const Route = createFileRoute("/charts-bots")({
  validateSearch: (search): BotsSearch => ({
    engine: search["engine"] === "helix" ? "helix" : undefined,
    mode: search["mode"] === "live" ? "live" : undefined,
  }),
  head: () => import.meta.env["VITE_VETO_CHARTS_PRODUCT_SITE"] === "true" ? {} : ({ meta: [
    { title: "VETO Bots — Trading Automation & Strategy Research | VETO Intelligence" },
    { name: "description", content: "Explore VETO Bots trading automation, exchange access, risk controls and separate strategy testing. Live trading is subject to verified permissions." },
  ] }),
  component: VetoBotModesPage,
});

function VetoBotModesPage() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const { engine, mode = "paper" } = Route.useSearch();
  const navigate = Route.useNavigate();
  const helix = engine === "helix";

  return <main className="vi-workspace vi-page" data-vc210-public-bots="true">
    <div className="vi-container">
      <header className="vi-heading vi-product-masthead vi-product-masthead--bots vi-compact-heading" data-mode={mode}>
        <div>
          <h1>VETO Bots</h1>
          <p>{ru ? "Автоматизация торговых стратегий, подключение бирж и контроль риска." : "Explore trading automation, exchange connections and risk controls. Verify LIVE availability for your account."}</p>
        </div>
        <VetoProductArt kind="lanes"/>
      </header>
      <section className="vi-panel vi-bot-picker" aria-label={ru ? "Настройка бота" : "Bot setup"}>
        <fieldset>
          <legend>{ru ? "Торговый режим" : "Trading mode"}</legend>
          <div className="vi-mode vi-bot-options">
            <button type="button" className="vi-action" aria-pressed={mode === "paper"}
              onClick={() => void navigate({ search: { engine } })}>
              <strong><FlaskConical size={16} aria-hidden="true"/> {ru ? "Тестирование" : "Strategy Testing"}</strong>
              <span>{ru ? "Торговля на виртуальном капитале" : "Trade with virtual capital"}</span>
            </button>
            <button type="button" className="vi-action" data-mode="preview" aria-pressed={mode === "live"}
              onClick={() => void navigate({ search: { engine, mode: "live" } })}>
              <strong><LockKeyhole size={16} aria-hidden="true"/> Live Preview</strong>
              <span>{ru ? "Исполнение отключено" : "Execution disabled"}</span>
            </button>
          </div>
        </fieldset>
      </section>
      {mode === "live" && <VetoLiveWorkspace ru={ru} helix={helix}/>}
      {mode === "paper" && !helix && <section className="vi-panel">
        <h2>{ru ? "Стратегии VETO" : "VETO strategies"}</h2>
        <p>{ru ? "Выберите стратегию и виртуальный капитал. Запуски, комиссии, исполнения и причины WAIT доступны в журнале симуляции при наличии доступа."
          : "Choose a strategy and virtual capital. Runs, costs, fills and WAIT reasons appear in your simulation ledger when access is available."}</p>
        <div className="vi-mode vi-bot-options">
          {vetoStrategies.map(bot => <a key={bot.id} className="vi-action"
            href={accountHref("bots", null, "paper", bot.protocol)}>
            <strong>{bot.label}</strong>
            <span>{ru ? "Настроить симуляцию" : "Configure simulation"} <ArrowRight size={14} aria-hidden="true"/></span>
          </a>)}
        </div>
        <div className="vi-actions"><a className="vi-action" href={accountHref("exchange")}>
          {ru ? "Подключения бирж" : "Exchange Hub"} <ArrowRight size={16} aria-hidden="true"/>
        </a></div>
      </section>}
      <section className="vi-panel vi-bots-secondary">
        <h2>HELIX Private</h2>
        <p>{ru ? "HELIX Private: анализ решений, контроль риска, биржевые подключения и готовность к торговле."
          : "HELIX Private combines decision research, risk mandates, exchange connectivity and execution-readiness controls."}</p>
        <div className="vi-actions"><Link className="vi-action" to="/helix-private" search={mode === "live" ? { mode } : {}}>
          {ru ? "Открыть HELIX Private" : "Open HELIX Private"} <ArrowRight size={16}/>
        </Link></div>
      </section>
    </div>
  </main>;
}
