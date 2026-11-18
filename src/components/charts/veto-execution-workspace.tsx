import { ArrowUpRight, LockKeyhole } from "lucide-react";
import { HELIX_VENUES } from "@/domain/veto-helix-catalog";
import "./veto-platform.css";

export function VetoLiveWorkspace({ ru, helix = false, positionsOnly = false }: {
  ru: boolean;
  helix?: boolean;
  positionsOnly?: boolean;
}) {
  const disabled = ru ? "Исполнение отключено" : "Execution disabled";
  const labels = ru
    ? ["Биржа и счёт", "Капитал", "Стратегия", "Допуск по риску", "Экстренная остановка"]
    : ["Venue and account", "Available capital", "Strategy", "Risk authorization", "Emergency stop"];
  const values = ru
    ? ["Нужно подключение", "Данные недоступны", "Нужна настройка", "Ожидает проверки", "Пульт недоступен"]
    : ["Connection required", "Data unavailable", "Configuration required", "Awaiting verification", "Control unavailable"];

  return <section className="vi-workspace vi-tabs-page" aria-label="Live Trading" data-veto-live-workspace>
    {!positionsOnly && <>
      <header className="vi-section-heading">
        <h2>Live Trading</h2>
        <span className="vi-state"><LockKeyhole size={13}/>{disabled}</span>
      </header>
      <div className="vi-grid">
        {labels.map((label, index) => <div className="vi-panel vi-metric" key={label}>
          <span>{label}</span><strong>{values[index]}</strong>
        </div>)}
      </div>
      <div className="vi-panel">
        <h3>{ru ? "Готовность подключения" : "Connection readiness"}</h3>
        <p>{ru
          ? "Реальный счёт, разрешения и лимиты должны быть подтверждены перед запуском."
          : "A real account, permissions and risk limits require verification before execution can start."}</p>
        <div className="vi-actions">
          <a className="vi-action" href={helix ? "/helix-private?view=exchanges&mode=live" : "/account?view=exchange"}>
            {ru ? "Посмотреть подключения" : "Review connections"} <ArrowUpRight size={15}/>
          </a>
        </div>
      </div>
    </>}
    <div className="vi-panel">
      <h3>{ru ? "Позиции, ордера и исполнения" : "Positions, orders and executions"}</h3>
      <p>{ru ? "Подтверждённый журнал Live недоступен." : "A verified Live ledger is unavailable."}</p>
      <div className="vi-table" tabIndex={0} role="region" aria-label={ru ? "Таблица ордеров" : "Order table"}>
        <table>
          <thead><tr>{(ru ? ["Биржа", "Вход", "Стоп", "Объём", "PnL", "Комиссии", "Статус"] :
            ["Venue", "Entry", "Stop", "Quantity", "PnL", "Fees", "Status"]).map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
          <tbody><tr><td colSpan={7}>{ru ? "Ожидается подтверждённое подключение" : "Awaiting a verified connection"}</td></tr></tbody>
        </table>
      </div>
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
