import { useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  Activity, ArrowDownUp, ArrowUpRight, Bell, BellOff, Clock3, DatabaseZap,
  RadioTower, Search, ShieldCheck, ShieldOff,
} from "lucide-react";
import { AssetMark } from "@/components/shared/asset-identity";
import { decisionReason } from "@/components/command/decision-experience";
import type { VetoLiveSnapshot } from "@/data/intelligence/use-veto-live";
import {
  classifyOpportunity, filterOpportunities, rankOpportunities,
  type OpportunityFilter, type OpportunitySort, type OpportunityStatus,
} from "@/domain/live-opportunity-radar";
import { useI18n } from "@/lib/i18n";
import { useLiveEntryAlerts } from "@/hooks/use-live-entry-alerts";
import "./live-opportunity-board.css";

type Props = {
  snapshots: VetoLiveSnapshot[];
  now: number;
  activeSymbol: string;
  onSelect: (symbol: string) => void;
};

function marketPrice(price: number | null, ru: boolean) {
  if (price === null || !Number.isFinite(price) || price <= 0) return "—";
  return new Intl.NumberFormat(ru ? "ru-RU" : "en-US", {
    style: "currency", currency: "USD", maximumFractionDigits: price < 1 ? 5 : 2,
  }).format(price);
}

function statusLabel(status: OpportunityStatus, state: VetoLiveSnapshot["state"], ru: boolean) {
  if (status === "OFFLINE") return ru ? "НЕТ LIVE-РЕШЕНИЯ" : "NO LIVE DECISION";
  if (status === "ENTRY") {
    if (state === "ENTER_LONG") return ru ? "ВХОД LONG" : "ENTER LONG";
    return ru ? "ВХОД SHORT" : "ENTER SHORT";
  }
  if (status === "WAIT") return ru ? "ОЖИДАТЬ" : "WAIT";
  return ru ? "ВХОД ЗАПРЕЩЁН" : "VETO";
}

function observationTime(value: number, ru: boolean) {
  if (!Number.isFinite(value) || value <= 0) return "—";
  return new Date(value).toLocaleTimeString(ru ? "ru-RU" : "en-GB", {
    hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "UTC",
  }) + " UTC";
}

export function LiveOpportunityBoard({ snapshots, now, activeSymbol, onSelect }: Props) {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const alerts = useLiveEntryAlerts(snapshots, now, ru);
  const [filter, setFilter] = useState<OpportunityFilter>("all");
  const [sort, setSort] = useState<OpportunitySort>("priority");
  const [query, setQuery] = useState("");
  const ranked = rankOpportunities(snapshots, now, sort);
  const visible = filterOpportunities(ranked, filter, query);
  const counts = {
    ENTRY: ranked.filter((item) => item.status === "ENTRY").length,
    WAIT: ranked.filter((item) => item.status === "WAIT").length,
    VETO: ranked.filter((item) => item.status === "VETO").length,
    OFFLINE: ranked.filter((item) => item.status === "OFFLINE").length,
  };
  const active = ranked.find((item) => item.snapshot.symbol === activeSymbol);
  const selected = active?.snapshot;
  const selectedStatus = selected ? classifyOpportunity(selected, now) : "OFFLINE";
  const actionable = counts.ENTRY > 0;

  const filters: { id: OpportunityFilter; en: string; ru: string; count: number }[] = [
    { id: "all", en: "All markets", ru: "Все рынки", count: ranked.length },
    { id: "entries", en: "Entry cleared", ru: "Есть допуск", count: counts.ENTRY },
    { id: "watching", en: "Watching", ru: "Ожидание", count: counts.WAIT },
    { id: "blocked", en: "Blocked", ru: "Заблокировано", count: counts.VETO },
  ];

  return (
    <section className="veto-opportunity" aria-labelledby="veto-opportunity-title">
      <div className="veto-opportunity__intro">
        <div>
          <div className="veto-opportunity__eyebrow"><RadioTower size={15} aria-hidden="true" /> VETO / LIVE OPPORTUNITY RADAR</div>
          <h2 id="veto-opportunity-title">{ru ? "Что VETO видит прямо сейчас" : "What VETO sees right now"}</h2>
          <p>{ru
            ? "Публичная лента решений из рыночного движка. Допуск, ожидание и блокировки — без выдуманных сигналов."
            : "Public, evidence-backed market decisions. Clear entries, waits and risk blocks — never invented signals."}</p>
        </div>
        <Link to="/proof" className="veto-opportunity__proof-link">
          {ru ? "История и доказательства" : "History & proof"} <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
      </div>

      <div className="veto-opportunity__pulse" role="status">
        <div className="veto-opportunity__pulse-main" data-state={actionable ? "active" : "quiet"}>
          {actionable ? <Activity size={21} aria-hidden="true" /> : <ShieldCheck size={21} aria-hidden="true" />}
          <div>
            <strong>{actionable
              ? (ru ? counts.ENTRY + " подтверждённых направлений" : counts.ENTRY + " current entry decisions")
              : (ru ? "Подтверждённых входов сейчас нет" : "No confirmed entries at this moment")}</strong>
            <span>{ru
              ? "Отсутствие сигнала — тоже решение. VETO не открывает позиции без свежих подтверждений."
              : "No signal is also a decision. VETO does not clear entries without fresh verified evidence."}</span>
          </div>
        </div>
        <div className="veto-opportunity__counters" aria-label={ru ? "Сводка решений" : "Decision counts"}>
          <span data-kind="entry"><b>{counts.ENTRY}</b><small>ENTRY</small></span>
          <span data-kind="wait"><b>{counts.WAIT}</b><small>WAIT</small></span>
          <span data-kind="veto"><b>{counts.VETO}</b><small>VETO</small></span>
          <span data-kind="offline"><b>{counts.OFFLINE}</b><small>{ru ? "НЕТ ДАННЫХ" : "NO DATA"}</small></span>
        </div>
      </div>

      <div className="veto-opportunity__toolbar">
        <div className="veto-opportunity__filters" aria-label={ru ? "Фильтр решений" : "Decision filter"}>
          {filters.map((item) => (
            <button
              type="button" key={item.id} aria-pressed={filter === item.id}
              data-active={filter === item.id}
              onClick={() => setFilter(item.id)}
            >
              {ru ? item.ru : item.en}<b>{item.count}</b>
            </button>
          ))}
        </div>
        <div className="veto-opportunity__tools">
          <label className="veto-opportunity__search">
            <Search size={15} aria-hidden="true" />
            <input
              type="search" value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={ru ? "Найти актив" : "Find asset"}
              aria-label={ru ? "Найти актив" : "Find asset"}
            />
          </label>
          <label className="veto-opportunity__sort">
            <ArrowDownUp size={14} aria-hidden="true" />
            <select
              aria-label={ru ? "Сортировка решений" : "Sort decisions"}
              value={sort}
              onChange={(event) => setSort(event.target.value as OpportunitySort)}
            >
              <option value="priority">{ru ? "По статусу" : "By status"}</option>
              <option value="recent">{ru ? "По времени" : "Most recent"}</option>
            </select>
          </label>
        </div>
      </div>

      <div className="veto-opportunity__alerts">
        <div className="veto-opportunity__alerts-copy">
          {alerts.enabled ? <Bell size={17} aria-hidden="true" /> : <BellOff size={17} aria-hidden="true" />}
          <div>
            <strong>{ru ? "Уведомления о новых подтверждённых входах" : "Alerts for newly verified entries"}</strong>
            <small>{alerts.notice === "unsupported"
              ? (ru ? "Этот браузер не поддерживает локальные уведомления." : "This browser cannot show local notifications.")
              : alerts.notice === "denied"
                ? (ru ? "Браузер отклонил разрешение. Измените его в настройках сайта." : "Browser permission was denied. Update this site's notification permissions.")
                : alerts.notice === "error"
                  ? (ru ? "Не удалось включить уведомления." : "Could not enable notifications.")
                  : (ru ? "Только пока страница открыта. Никаких уведомлений о старых сигналах."
                        : "Works only while this page is open. Past signals are never replayed.")}</small>
          </div>
        </div>
        <button type="button" aria-pressed={alerts.enabled} onClick={() => void alerts.toggle()}
          data-enabled={alerts.enabled} disabled={!alerts.supported}>
          {alerts.enabled ? (ru ? "ВЫКЛЮЧИТЬ" : "DISABLE") : (ru ? "ВКЛЮЧИТЬ" : "ENABLE")}
        </button>
      </div>
      <div className="veto-opportunity__grid" aria-label={ru ? "Доступные решения" : "Available decisions"}>
        {visible.map(({ snapshot, status }) => {
          const isCurrent = status !== "OFFLINE";
          const isSelected = snapshot.symbol === activeSymbol;
          return (
            <button
              type="button" key={snapshot.symbol}
              className="veto-opportunity__card"
              data-status={status}
              data-selected={isSelected}
              aria-pressed={isSelected}
              onClick={() => onSelect(snapshot.symbol)}
            >
              <span className="veto-opportunity__card-head">
                <AssetMark symbol={snapshot.symbol} size={32} />
                <span className="veto-opportunity__asset">
                  <strong>{snapshot.symbol}</strong><small>USDT PERP</small>
                </span>
                <span className="veto-opportunity__state">{statusLabel(status, snapshot.state, ru)}</span>
              </span>
              <span className="veto-opportunity__card-price">
                <strong>{snapshot.priceState === "LIVE" || snapshot.priceState === "STALE"
                  ? marketPrice(snapshot.price, ru) : "—"}</strong>
                <small>{snapshot.priceState === "LIVE"
                  ? (ru ? "КОТИРОВКА LIVE" : "LIVE QUOTE")
                  : snapshot.priceState === "STALE"
                    ? (ru ? "КОТИРОВКА УСТАРЕЛА" : "STALE QUOTE")
                    : (ru ? "НЕТ КОТИРОВКИ" : "NO QUOTE")}</small>
              </span>
              <span className="veto-opportunity__card-reason">
                {isCurrent
                  ? decisionReason(snapshot.summaryCode, ru)
                  : (ru ? "Нет свежих подтверждённых данных для публичного решения." : "Fresh, verified evidence is unavailable for a public decision.")}
              </span>
              <span className="veto-opportunity__card-footer">
                <span><Clock3 size={12} aria-hidden="true" />
                  {isCurrent ? observationTime(snapshot.updatedAt, ru) : (ru ? "ОЖИДАНИЕ ДАННЫХ" : "AWAITING DATA")}
                </span>
                <span>{isSelected ? (ru ? "В ФОКУСЕ" : "IN FOCUS") : (ru ? "РАЗОБРАТЬ" : "INSPECT")} <ArrowUpRight size={14} aria-hidden="true" /></span>
              </span>
            </button>
          );
        })}
        {visible.length === 0 && (
          <div className="veto-opportunity__empty">
            <ShieldOff size={27} aria-hidden="true" />
            <strong>{ru ? "Нет подтверждённых решений для этого фильтра" : "No verified decisions match this filter"}</strong>
            <p>{ru
              ? "Фильтр не создаёт сигналы. Можно посмотреть все активы или дождаться свежего решения."
              : "Filters never manufacture signals. View all markets or wait for fresh evidence."}</p>
            <button type="button" onClick={() => { setFilter("all"); setQuery(""); }}>
              {ru ? "Показать все активы" : "View all markets"}
            </button>
          </div>
        )}
      </div>

      {selected && (
        <div className="veto-opportunity__spotlight" aria-label={ru ? "Проверка выбранного актива" : "Selected asset review"}>
          <div className="veto-opportunity__spotlight-lead">
            <span className="veto-opportunity__eyebrow"><DatabaseZap size={14} aria-hidden="true" /> VETO / DECISION BREAKDOWN</span>
            <h3>{selected.symbol} · {statusLabel(selectedStatus, selected.state, ru)}</h3>
            <p>{selectedStatus === "OFFLINE"
              ? (ru ? "Свежего доказанного решения сейчас нет. Последний снимок нельзя использовать для входа." : "No fresh decision is available. A cached snapshot must not be used as an entry.")
              : decisionReason(selected.summaryCode, ru)}</p>
          </div>
          <div className="veto-opportunity__spotlight-conditions">
            <span className="veto-opportunity__eyebrow">{ru ? "ЧТО ИЗМЕНИТ ОЦЕНКУ" : "RECONSIDERATION CONDITION"}</span>
            <strong>{selectedStatus !== "OFFLINE" && selected.nextTrigger
              ? decisionReason(selected.nextTrigger, ru)
              : (ru ? "Нужны новые подтверждённые наблюдения рынка." : "New verified market observations are required.")}</strong>
            <small>{selectedStatus === "OFFLINE"
              ? (ru ? "Решение недоступно" : "Decision unavailable")
              : (ru ? "Решение · " : "Decision · ") + observationTime(selected.updatedAt, ru) +
                " · " + (selected.decision.source === "ADMISSION" ? "Trade Admission" : "Market Safety")}</small>
          </div>
        </div>
      )}
      <div className="veto-opportunity__footnote">
        <ShieldCheck size={16} aria-hidden="true" />
        <p>{ru
          ? "Рыночный допуск не означает разрешение на личную сделку. Для исполнения отдельно проверяются портфель, риск, ликвидность и издержки. Уверенность модели не является вероятностью прибыли. История результатов — только по проверенным наблюдениям."
          : "Market admission is not personal trade authorization. Execution requires independent portfolio, risk, liquidity and cost checks. Model confidence is not a probability of profit. Performance claims require verified outcomes."}</p>
        <Link to="/auth">{ru ? "Мой VETO" : "My VETO"} <ArrowUpRight size={15} aria-hidden="true" /></Link>
      </div>
    </section>
  );
}
