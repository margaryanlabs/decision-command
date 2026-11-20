import { ArrowUpRight, LockKeyhole } from "lucide-react";
import { HELIX_VENUES } from "@/domain/veto-helix-catalog";
import "./veto-platform.css";

export function VetoLiveWorkspace({ ru, helix = false, positionsOnly = false }: {
  ru: boolean;
  helix?: boolean;
  positionsOnly?: boolean;
}) {
  const disabled = ru ? "Исполнение отключено" : "Execution disabled";
  return <section className="vi-workspace vi-live-preview vi-panel" aria-label="Live Trading" data-veto-live-workspace>
    <header className="vi-section-heading">
      <h3>{positionsOnly ? (ru ? "Журнал исполнения" : "Execution ledger") : "Live Preview"}</h3>
      <span className="vi-state"><LockKeyhole size={13} aria-hidden="true"/>{disabled}</span>
    </header>
    <p>{positionsOnly
      ? (ru ? "Журнал появится, когда будет доступно подтверждённое подключение и исполнение."
        : "The ledger becomes available when an exchange connection and execution are verified.")
      : (ru ? "Для запуска нужны подтверждённое подключение биржи, разрешение на торговлю и проверенные лимиты риска."
        : "Starting Live requires a verified exchange connection, trading permission and confirmed risk limits.")}</p>
    <div className="vi-actions">
      <a className="vi-action" href={helix ? "/helix-private?view=exchanges&mode=live" : "/account?view=exchange"}>
        {ru ? "Посмотреть подключения" : "Review connections"} <ArrowUpRight size={15}/>
      </a>
      <a className="vi-action" href="/support?article=paper-live">{ru ? "О режимах Paper и Live" : "About Paper and Live"}</a>
    </div>
  </section>;
}

export function VetoHelixVenues({ ru }: { ru: boolean }) {
  return <section className="vi-workspace">
    <div className="vi-section-heading"><h2>{ru ? "Биржи HELIX" : "HELIX exchanges"}</h2></div>
    <div className="vi-grid">
      {HELIX_VENUES.map(venue => <article className="vi-panel" key={venue.id}>
        <div className="vi-venue">
          <img src={"/assets/exchanges/" + venue.name.toLowerCase() + ".svg"} alt="" width={33} height={33}/>
          <div><h3>{venue.name}</h3><p>{venue.market}</p></div>
          <span className="vi-state">{ru ? "Нет Live-подключения" : "No Live connection"}</span>
        </div>
        <p>{venue.publicReadOnly
          ? (ru ? "Доступно наблюдение по публичному адресу." : "Public address observation is available.")
          : (ru ? "Подключение HELIX ожидает проверки." : "HELIX connection awaits verification.")}</p>
      </article>)}
    </div>
    <div className="vi-actions">
      <a className="vi-action" href="/account?view=exchange">
        Exchange Command <ArrowUpRight size={15}/>
      </a>
    </div>
  </section>;
}
