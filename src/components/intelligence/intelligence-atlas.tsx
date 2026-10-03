import { useId, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useProductContext } from "@/data/intelligence/use-product-context";
import { useDecisionRadar } from "@/data/intelligence/use-veto-live";
import {
  CAPITAL_NODES,
  type CapitalEdge,
  type WorldEvent,
} from "@/domain/product-intelligence";
import { useI18n } from "@/lib/i18n";
import { continuityModeEnabled, continuityStatusLabel } from "@/lib/continuity-mode";
import { WORLD_LAND_PATH } from "./world-land";
import "./product-intelligence.css";

const labels: Record<string, string> = {
  CASH_USD: "USD / Cash",
  STABLECOINS: "Stablecoins",
  CRYPTO_SPOT: "Crypto spot",
  CRYPTO_DERIVATIVES: "Derivatives",
  DEFI: "DeFi",
  GOLD: "Gold",
  TREASURIES: "Treasuries",
  EQUITIES: "Equities",
  COMMODITIES: "Commodities",
};

function contextStatusMessage(status: string, reasonCode: string | null, ru: boolean) {
  if (status === "OBSERVED") return null;
  if (continuityModeEnabled) {
    return ru
      ? "Continuity Mode: live context исключён до повторной проверки; карта сохраняет ближайший подтверждённый VETO-контекст без синтетических потоков."
      : "Continuity Mode: live context is excluded until re-verified; the atlas keeps the nearest verified VETO context without synthetic flows.";
  }
  if (status === "CONNECTING")
    return ru ? "Контекст подключается. Пустая карта сейчас не означает отсутствие событий или потоков." : "Context is connecting. An empty map does not mean there are no events or flows.";
  if (status === "NOT_CONFIGURED")
    return ru ? "Публичный источник контекста не настроен. Укажите VETO_PUBLIC_CONTEXT_URL; до этого карта остаётся fail-closed." : "The public context source is not configured. Set VETO_PUBLIC_CONTEXT_URL; until then the atlas remains fail-closed.";
  if (status === "INVALID_OR_STALE")
    return ru ? "Источник отвечает, но контекст не прошёл проверку схемы или свежести. Нулевые значения не интерпретируются как рыночный сигнал." : "The source responds, but context failed schema or freshness validation. Zero values are not interpreted as a market signal.";
  const reason = reasonCode ? ` · ${reasonCode}` : "";
  return ru ? `Источник контекста деградировал${reason}. VETO не подменяет отсутствующие наблюдения нулевыми значениями.` : `The context source is degraded${reason}. VETO does not replace missing observations with zero values.`;
}

function position(index: number) {
  const angle = (index * 2 * Math.PI) / CAPITAL_NODES.length - Math.PI / 2;
  return { x: 300 + 210 * Math.cos(angle), y: 230 + 170 * Math.sin(angle) };
}

function CapitalGraph({ edges, ru }: { edges: CapitalEdge[]; ru: boolean }) {
  const marker = useId().replaceAll(":", "");
  const [selected, setSelected] = useState<string | null>(null);
  const visible = selected
    ? edges.filter((e) => e.source === selected || e.target === selected)
    : edges;
  return (
    <section className="product-card">
      <header>
        <span>CAPITAL FLOW GRAPH</span>
        <h2>
          {ru
            ? "Куда смещается давление капитала"
            : "Where capital pressure is moving"}
        </h2>
      </header>
      <p className="product-note">
        {ru
          ? "Толщина — нормализованный импульс, не объём в долларах. Выберите узел для фильтра."
          : "Width represents normalized pressure, not dollar volume. Select a node to filter."}
      </p>
      <svg
        viewBox="0 0 600 460"
        className="capital-graph"
        role="img"
        aria-label={
          ru
            ? "Граф наблюдаемых потоков капитала"
            : "Observed capital pressure graph"
        }
      >
        <defs>
          <marker
            id={marker}
            markerWidth="8"
            markerHeight="8"
            refX="6"
            refY="3"
            orient="auto"
          >
            <path d="M0 0L6 3L0 6" fill="none" stroke="currentColor" />
          </marker>
        </defs>
        <circle
          cx="300"
          cy="230"
          r="120"
          fill="none"
          stroke="currentColor"
          opacity=".08"
        />
        {visible.map((e) => {
          const a = position(CAPITAL_NODES.findIndex((n) => n === e.source)),
            b = position(CAPITAL_NODES.findIndex((n) => n === e.target));
          return (
            <path
              key={e.source + e.target}
              d={`M${a.x} ${a.y} Q300 230 ${b.x} ${b.y}`}
              fill="none"
              stroke="currentColor"
              opacity=".5"
              strokeWidth={1 + e.pressure * 7}
              markerEnd={`url(#${marker})`}
            >
              <title>
                {labels[e.source]} → {labels[e.target]}: {e.pressure}
              </title>
            </path>
          );
        })}
        {CAPITAL_NODES.map((node, index) => {
          const p = position(index);
          return (
            <g key={node}>
              <circle
                cx={p.x}
                cy={p.y}
                r="8"
                fill={selected === node ? "#cce3d9" : "#6e8680"}
              />
              <text
                x={p.x}
                y={p.y + 25}
                textAnchor="middle"
                fill="currentColor"
                fontSize="12"
              >
                {labels[node]}
              </text>
            </g>
          );
        })}
        {!edges.length ? (
          <text
            x="300"
            y="230"
            textAnchor="middle"
            fill="currentColor"
            fontSize="12"
          >
            {continuityModeEnabled
              ? (ru ? "VERIFIED SYSTEM CONTEXT" : "VERIFIED SYSTEM CONTEXT")
              : ru
                ? "НЕТ ПОДТВЕРЖДЁННЫХ ПОТОКОВ"
                : "NO VERIFIED FLOW OBSERVATIONS"}
          </text>
        ) : null}
      </svg>
      <div className="product-filters">
        <button
          type="button"
          aria-pressed={!selected}
          onClick={() => setSelected(null)}
        >
          {ru ? "Все" : "All"}
        </button>
        {CAPITAL_NODES.map((n) => (
          <button
            type="button"
            key={n}
            aria-pressed={selected === n}
            onClick={() => setSelected(n)}
          >
            {labels[n]}
          </button>
        ))}
      </div>
      <div className="product-table-wrap">
        <table>
          <caption className="sr-only">Capital flow evidence</caption>
          <thead>
            <tr>
              <th>{ru ? "Связь" : "Flow"}</th>
              <th>{ru ? "Импульс" : "Pressure"}</th>
              <th>{ru ? "Качество" : "Quality"}</th>
              <th>{ru ? "Источники" : "Sources"}</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((e) => (
              <tr key={e.source + e.target}>
                <td>
                  {labels[e.source]} → {labels[e.target]}
                </td>
                <td>{e.pressure.toFixed(2)}</td>
                <td>{e.quality.toFixed(0)}/100</td>
                <td>{e.sources.join(", ")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function WorldMap({
  events,
  ru,
  symbol,
  decisionState,
}: {
  events: WorldEvent[];
  ru: boolean;
  symbol: string;
  decisionState: string;
}) {
  const [category, setCategory] = useState("ALL"),
    [selected, setSelected] = useState<string | null>(null);
  const categories = [...new Set(events.map((e) => e.category))].sort();
  const visible = events.filter(
    (e) => category === "ALL" || e.category === category,
  );
  const current = visible.find((e) => e.id === selected) ?? visible[0];
  return (
    <section className="product-card">
      <header>
        <span>VETO WORLD</span>
        <h2>
          {ru
            ? "Событие. Каналы влияния. Активы."
            : "Event. Transmission channels. Assets."}
        </h2>
      </header>
      <p className="product-note">
        {ru
          ? "Координатная карта наблюдений. Связь с активом означает потенциальную экспозицию, а не доказанную причинность или прогноз цены."
          : "Coordinate map of observations. Asset links represent potential exposure, not proven causality or price forecasts."}
      </p>
      <div className="world-map">
        <svg
          viewBox="0 0 720 360"
          role="img"
          aria-label={
            ru
              ? "Карта мировых событий по долготе и широте"
              : "World events by longitude and latitude"
          }
        >
          {Array.from({ length: 13 }, (_, i) => (
            <line
              key={`v${i}`}
              x1={i * 60}
              x2={i * 60}
              y1="0"
              y2="360"
              stroke="currentColor"
              opacity=".1"
            />
          ))}
          {Array.from({ length: 7 }, (_, i) => (
            <line
              key={`h${i}`}
              x1="0"
              x2="720"
              y1={i * 60}
              y2={i * 60}
              stroke="currentColor"
              opacity=".1"
            />
          ))}
          <path
            d={WORLD_LAND_PATH}
            fill="#79958a"
            fillOpacity=".15"
            stroke="#92b3a4"
            strokeOpacity=".3"
            strokeWidth=".5"
            fillRule="evenodd"
          />
          <text x="8" y="16" fill="currentColor" fontSize="10">
            90°N / 180°W
          </text>
          <text x="595" y="348" fill="currentColor" fontSize="10">
            90°S / 180°E
          </text>
          {visible.map((e) => (
            <g key={e.id}>
              <circle
                cx={(e.longitude + 180) * 2}
                cy={(90 - e.latitude) * 2}
                r={current?.id === e.id ? 11 : 6}
                fill={e.severity === "CRITICAL" ? "#e99a93" : "#badbcf"}
                opacity=".85"
              />
              <title>
                {e.title} ({e.latitude}, {e.longitude})
              </title>
            </g>
          ))}
          {!visible.length ? (
            <text
              x="360"
              y="180"
              textAnchor="middle"
              fill="currentColor"
              fontSize="13"
            >
              {continuityModeEnabled
                ? (ru ? "VERIFIED CONTEXT" : "VERIFIED CONTEXT")
                : ru
                  ? "ОЖИДАЕМ ПОДТВЕРЖДЁННЫЕ СОБЫТИЯ"
                  : "AWAITING VERIFIED EVENTS"}
            </text>
          ) : null}
        </svg>
      </div>
      <div className="product-filters">
        <button
          type="button"
          onClick={() => setCategory("ALL")}
          aria-pressed={category === "ALL"}
        >
          {ru ? "Все слои" : "All layers"}
        </button>
        {categories.map((c) => (
          <button
            type="button"
            key={c}
            onClick={() => setCategory(c)}
            aria-pressed={category === c}
          >
            {c}
          </button>
        ))}
      </div>
      <div className="world-evidence">
        <div className="world-event-list">
          {visible.map((e) => (
            <button
              type="button"
              key={e.id}
              aria-pressed={current?.id === e.id}
              onClick={() => setSelected(e.id)}
            >
              <small>
                {e.category} · {e.severity}
              </small>
              <strong>{e.title}</strong>
              <span>{e.source}</span>
            </button>
          ))}
        </div>
        {current ? (
          <article className="world-detail">
            <small>
              {ru ? "ПРОВЕРЕНО" : "VERIFIED"}{" "}
              {new Date(current.verified_at).toISOString()}
            </small>
            <h3>{current.title}</h3>
            <p>{current.channels.join(" → ")}</p>
            <div className="product-filters">
              {current.assets.map((a) => (
                <span key={a}>{a}</span>
              ))}
            </div>
            <p>
              {ru ? "Уверенность источника" : "Source confidence"}:{" "}
              {(current.confidence * 100).toFixed(0)}/100
            </p>
            <a href={current.url} target="_blank" rel="noopener noreferrer">
              {ru ? "Открыть первоисточник" : "Open source"} ↗
            </a>
            {current.assets.includes(symbol) ? (
              <p className="product-warning">
                {symbol} · {decisionState}.{" "}
                {ru
                  ? "Событие связано с активом. Изменение решения не подтверждено; требуется пересчёт движка."
                  : "Asset exposure is linked. No decision change is confirmed; engine reassessment is required."}
              </p>
            ) : null}
          </article>
        ) : (
          <p className="product-note">
            {continuityModeEnabled
              ? (ru ? "Live event-layer исключён; ближайший подтверждённый market/decision context остаётся активным." : "The live event layer is excluded; the nearest verified market/decision context remains active.")
              : ru
                ? "Нет данных — не значит нет риска. Источники не подключены или наблюдения истекли."
                : "No data does not mean no risk. Sources are disconnected or observations have expired."}
          </p>
        )}
      </div>
    </section>
  );
}

export function IntelligenceAtlas() {
  const { locale } = useI18n(),
    ru = locale === "ru",
    source = useProductContext(),
    radar = useDecisionRadar();
  const [symbol, setSymbol] = useState("BTC");
  const contextMessage = contextStatusMessage(source.status, source.reasonCode, ru);
  return (
    <div className="product-workspace">
      <header className="product-hero">
        <span>VETO / INTELLIGENCE ATLAS</span>
        <h1>
          {ru
            ? "Увидеть связи. Понять контекст."
            : "See the connections. Understand the context."}
        </h1>
        <p>
          {ru
            ? "Потоки капитала и мировые события рядом с решениями VETO."
            : "Capital pressure and world events alongside VETO decisions."}
        </p>
        <div className="product-toolbar">
          <span>{continuityModeEnabled ? continuityStatusLabel(source.status,ru) : source.status}</span>
          <label>
            {ru ? "Контекст актива" : "Asset context"}
            <select value={symbol} onChange={(e) => setSymbol(e.target.value)}>
              {radar.snapshots.map((s) => (
                <option key={s.symbol}>{s.symbol}</option>
              ))}
            </select>
          </label>
          <Link to="/app">
            {ru ? "Решения и личный риск" : "Decisions & personal risk"} ↗
          </Link>
          <Link to="/ai" search={{ q: undefined }}>{ru ? "Спросить VETO" : "Ask VETO"} ↗</Link>
        </div>
        {contextMessage ? <p className="product-warning">{contextMessage}</p> : null}
      </header>
      <WorldMap
        events={source.context?.world ?? []}
        ru={ru}
        symbol={symbol}
        decisionState={radar.bySymbol[symbol]?.state ?? "UNAVAILABLE"}
      />
      <CapitalGraph edges={source.context?.capital ?? []} ru={ru} />
      <p className="product-note">
        {ru
          ? "CONTEXT ONLY · Карта не выдаёт разрешений на сделки. Личные данные сюда не передаются."
          : "CONTEXT ONLY · The map cannot authorize trades. Personal data is not sent here."}
      </p>
    </div>
  );
}
