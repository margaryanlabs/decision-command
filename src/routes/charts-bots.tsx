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
  head: () => ({ meta: [
    { title: "VETO Bots — Paper & Live Trading | VETO Intelligence" },
    { name: "description", content: "Automated Trading & Strategy Execution for VETO strategies and HELIX Private." },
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
      <header className="vi-heading vi-product-masthead vi-product-masthead--bots" data-mode={mode}>
        <div>
          <h1>VETO Bots</h1>
          <p>{ru ? "Автоматизация торговли и исполнение стратегий" : "Automated Trading & Strategy Execution"}</p>
        </div>
        <VetoProductArt kind="lanes"/>
      </header>
      <section className="vi-panel vi-bot-picker" aria-label={ru ? "Настройка бота" : "Bot setup"}>
        <fieldset>
          <legend>{ru ? "Торговая система" : "Trading engine"}</legend>
          <div className="vi-mode vi-bot-options">
            <button type="button" className="vi-action" aria-pressed={!helix}
              onClick={() => void navigate({ search: { mode } })}>
              <strong>{ru ? "Стратегии VETO" : "VETO strategies"}</strong>
              <span>{vetoStrategies.map((bot) => bot.label).join(" · ")}</span>
            </button>
            <button type="button" className="vi-action" aria-pressed={helix}
              onClick={() => void navigate({ search: { engine: "helix", mode } })}>
              <strong>HELIX Private</strong>
              <span>{ru ? "Адаптивная торговая аналитика" : "Adaptive Trading Intelligence"}</span>
            </button>
          </div>
        </fieldset>
        <fieldset>
          <legend>{ru ? "Торговый режим" : "Trading mode"}</legend>
          <div className="vi-mode vi-bot-options">
            <button type="button" className="vi-action" aria-pressed={mode === "paper"}
              onClick={() => void navigate({ search: { engine } })}>
              <strong><FlaskConical size={16} aria-hidden="true"/> Paper Trading</strong>
              <span>{ru ? "Торговля на виртуальном капитале" : "Trade with virtual capital"}</span>
            </button>
            <button type="button" className="vi-action" aria-pressed={mode === "live"}
              onClick={() => void navigate({ search: { engine, mode: "live" } })}>
              <strong><LockKeyhole size={16} aria-hidden="true"/> Live Trading</strong>
              <span>{ru ? "Реальная биржа с контролем риска" : "Real exchange with risk controls"}</span>
            </button>
          </div>
        </fieldset>
      </section>
      {mode === "live" && <VetoLiveWorkspace ru={ru} helix={helix}/>}
      <section className="vi-panel">
        <h2>{helix ? "HELIX Private" : mode === "paper" ? "Paper Trading" : "Live Trading"}</h2>
        <p>{mode === "live"
          ? (ru ? "Для реального исполнения требуется подтверждённое подключение, проверка рисков и допуск к торговле." :
            "Live execution requires a verified exchange connection, risk checks and execution approval.")
          : helix
            ? (ru ? "В HELIX Command Center доступен просмотр журнала симуляций по вашему аккаунту." :
              "Review your account’s simulation ledger in HELIX Command Center.")
            : (ru ? "Выберите стратегию и виртуальный капитал. В кабинете доступны запуски, позиции, исполнения, комиссии и причины WAIT из журнала симуляции." :
              "Choose a strategy and virtual capital. The workspace shows runs, positions, fills, costs and WAIT reasons from the simulation ledger.")}</p>
        <div className="vi-actions">{helix
          ? <Link className="vi-action vi-action--primary" to="/helix-private" search={mode === "live" ? { mode } : {}}>
              {ru ? "Открыть HELIX Private" : "Open HELIX Private"} <ArrowRight size={16}/>
            </Link>
          : <a className="vi-action vi-action--primary" href={accountHref("bots", null, mode)}>
              {mode === "paper" ? (ru ? "Открыть Paper Trading" : "Open Paper Trading") :
                (ru ? "Открыть кабинет Live Trading" : "Open Live Trading workspace")} <ArrowRight size={16}/>
            </a>}</div>
      </section>
    </div>
  </main>;
}
