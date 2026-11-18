import { VetoProductArt } from "@/components/charts/veto-product-art";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, FlaskConical, LockKeyhole } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { VetoLiveWorkspace } from "@/components/charts/veto-execution-workspace";
import { accountHref, type ChartsBotMode } from "@/domain/veto-charts-account-route";

export const Route = createFileRoute("/charts-bots")({
  validateSearch: (search): { mode?: ChartsBotMode } => search["mode"] === "live" ? { mode: "live" } : {},
  head: () => ({ meta: [
    { title: "VETO Bots — Paper & Live Trading | VETO Intelligence" },
    { name: "description", content: "Trading automation and execution controls for VETO Intelligence." },
  ] }),
  component: VetoBotModesPage,
});

function VetoBotModesPage() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const { mode = "paper" } = Route.useSearch();
  const navigate = Route.useNavigate();

  return <main className="vi-workspace vi-page" data-vc210-public-bots="true">
    <div className="vi-container">
      <header className="vi-heading vi-product-masthead vi-product-masthead--bots" data-mode={mode}>
        <div>
          <span className="vi-eyebrow">{ru ? "Автоматизация и исполнение" : "Trading automation & execution"}</span>
          <h1>VETO Bots</h1>
          <p>{ru ? "Проверяйте стратегии на виртуальном капитале. Управляйте подключениями и допуском для Live Trading." :
            "Evaluate strategies with virtual capital. Review account connections and execution readiness for Live Trading."}</p>
          <div className="vi-mode" role="group" aria-label={ru ? "Торговый режим" : "Trading mode"}>
            <button type="button" className="vi-action" aria-pressed={mode === "paper"}
              onClick={() => void navigate({ search: {} })}><FlaskConical size={16}/>Paper Trading</button>
            <button type="button" className="vi-action" aria-pressed={mode === "live"}
              onClick={() => void navigate({ search: { mode: "live" } })}><LockKeyhole size={16}/>Live Trading</button>
          </div>
        </div>
        <VetoProductArt kind="lanes"/>
      </header>
      {mode === "paper" ? <section className="vi-panel">
        <h2>{ru ? "Проверка стратегии в рынке" : "Test a strategy as markets move"}</h2>
        <p>{ru ? "Выберите стратегию и виртуальный капитал. В кабинете доступны запуски, позиции, исполнения, комиссии и причины WAIT из журнала симуляции." :
          "Choose a strategy and virtual capital. The workspace shows runs, positions, fills, costs and WAIT reasons from the simulation ledger."}</p>
        <div className="vi-actions"><a className="vi-action vi-action--primary" href={accountHref("bots")}>
          {ru ? "Открыть Paper Trading" : "Open Paper Trading"} <ArrowRight size={16}/>
        </a></div>
      </section> : <>
        <VetoLiveWorkspace ru={ru}/>
        <div className="vi-actions vi-mode-footer"><a className="vi-action vi-action--primary" href={accountHref("bots", null, "live")}>
          {ru ? "Открыть кабинет Live Trading" : "Open Live Trading workspace"} <ArrowRight size={16}/>
        </a></div>
      </>}
      <footer className="vi-mode-footer">
        <Link className="vi-action" to="/helix-private">HELIX Private <ArrowRight size={16}/></Link>
      </footer>
    </div>
  </main>;
}
