import { ArrowUpRight, LockKeyhole } from "lucide-react";
import { HELIX_VENUES } from "@/domain/veto-helix-catalog";
import { VetoLiveBotControls, VetoManagedFuturesLedger } from "./veto-live-bot-controls";
import "./veto-platform.css";

export function VetoLiveWorkspace({ ru, helix = false, positionsOnly = false }: {
  ru: boolean;
  helix?: boolean;
  positionsOnly?: boolean;
}) {
  return <section className="vi-workspace vi-tabs-page" aria-label="Live Trading" data-veto-live-workspace>
    {!positionsOnly && <>
      <header className="vi-section-heading">
        <h2>Live Trading</h2>
        <span className="vi-state"><LockKeyhole size={13}/>{ru ? "Серверный допуск" : "Server authorization"}</span>
      </header>
      <VetoLiveBotControls ru={ru} helix={helix}/>
    </>}
    <VetoManagedFuturesLedger ru={ru} helix={helix}/>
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
        <p>{ru ? "Счёт, разрешения, синхронизация" : "Account, permissions, synchronization"} · —</p>
      </article>)}
    </div>
    <div className="vi-actions">
      <a className="vi-action" href="/account?view=exchange">
        Exchange Command <ArrowUpRight size={15}/>
      </a>
    </div>
  </section>;
}
