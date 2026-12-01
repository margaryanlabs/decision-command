import { lazy, Suspense } from "react";
import { ArrowUpRight, LockKeyhole } from "lucide-react";
import { VetoLiveBotControls, VetoManagedFuturesLedger } from "./veto-live-bot-controls";
import { VetoHelixRuntimePulse } from "./veto-helix-runtime-pulse";
import { VetoHelixPortfolio } from "./veto-helix-portfolio-master";
import { VetoHelixExchangeGuide } from "./veto-helix-operator-v243";
import "./veto-platform.css";

// HELIX and Account share the same authenticated exchange-manager API and state.
// This is a presentation entry only: no new authority or trading grant is added.
const HelixMarketTerminal = lazy(() => import("./veto-helix-live-terminal-v242")
  .then(module => ({ default: module.VetoHelixLiveTerminal })));

const SharedExchangeHub = lazy(() => import("./veto-charts-live-trading-lab")
  .then(module => ({ default: module.VetoChartsLiveTradingLab })));

export function VetoLiveWorkspace({ ru, helix = false, positionsOnly = false }: {
  ru: boolean;
  helix?: boolean;
  positionsOnly?: boolean;
}) {
  return <section className="vi-workspace vi-live-preview vi-panel" aria-label="Live Trading" data-veto-live-workspace>
    {!positionsOnly && <>
      <header className="vi-section-heading">
        <h3>{helix ? "HELIX / EXECUTION DESK" : "Live Preview"}</h3>
        <span className="vi-state"><LockKeyhole size={13} aria-hidden="true"/>{ru ? "Серверный допуск" : "Server authorization"}</span>
      </header>
      <p>{helix
        ? (ru ? "Проверяйте действительные подключения, состояние HELIX, лимиты и ордера в одном центре. Пуск разрешается только после серверной проверки конкретного счёта и торгового режима."
          : "Review verified connections, HELIX state, risk limits and execution records in one workspace. Start requires account- and market-specific server authorization.")
        : (ru ? "Для запуска нужны подтверждённое подключение биржи, разрешение на торговлю и проверенные лимиты риска."
          : "Starting Live requires a verified exchange connection, trading permission and confirmed risk limits.")}</p>
      {helix && <VetoHelixRuntimePulse ru={ru}/>}

      <div className="vi-actions">
        <a className="vi-action" href={helix ? "/helix-private?view=exchanges&mode=live" : "/account?view=exchange"}>
          {ru ? "Посмотреть подключения" : "Review connections"} <ArrowUpRight size={15}/>
        </a>
        {!helix && <a className="vi-action" href="/support?article=paper-live">{ru ? "О режимах Paper и Live" : "About Paper and Live"}</a>}
      </div>
      <VetoLiveBotControls ru={ru} helix={helix}/>
      {helix && <Suspense fallback={<p role="status">{ru?"Загрузка терминала HELIX…":"Loading HELIX market terminal…"}</p>}>
        <HelixMarketTerminal ru={ru}/>
      </Suspense>}
    </>}
    {helix && positionsOnly && <VetoHelixPortfolio ru={ru}/>}
    <VetoManagedFuturesLedger ru={ru} helix={helix}/>
  </section>;
}

/** A single Exchange Hub, also used by Account, instead of HELIX-only mock statuses. */
export function VetoHelixVenues({ ru }: { ru: boolean }) {
  return <section className="vi-workspace" data-veto-shared-exchange-hub="helix">

    <div className="vhp-hub-intro">
      <strong>{ru ? "Один центр подключения. Разные рынки." : "One Exchange Hub. Multiple market types."}</strong>
      <p>{ru
        ? "Выберите биржу и подключение. Spot и фьючерсы отображаются как возможности конкретного счёта — только когда права и серверный коннектор проверены. Дополнительные ключи могут требоваться по правилам биржи."
        : "Choose your exchange and account. Spot and Futures appear as account-specific capabilities only after permissions and the server connector are verified. Certain market types may require separate API credentials."}</p>
    </div>
    <Suspense fallback={<p role="status">{ru ? "Загружаем биржевые подключения…" : "Loading exchange connections…"}</p>}>
      <SharedExchangeHub ru={ru}
        onOpenHyperliquid={() => { window.location.assign("/account?view=exchange#charts-hyperliquid-mainnet"); }}/>
    </Suspense>
    <details className="vh-master-exchange-help">
      <summary>{ru?"Как подключить и проверить счёт":"Connection and verification guide"}</summary>
      <VetoHelixExchangeGuide ru={ru}/>
    </details>
  </section>;
}
