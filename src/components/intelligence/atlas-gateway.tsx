import { Link } from "@tanstack/react-router";
import { Activity, ArrowUpRight, Database, Globe2, Network, RadioTower } from "lucide-react";
import { useState } from "react";
import { AssetMark } from "@/components/shared/asset-identity";
import { Tag } from "@/components/shared/primitives";
import { useDataHealth } from "@/data/intelligence/use-data-health";
import { useProductContext } from "@/data/intelligence/use-product-context";
import { useDecisionRadar } from "@/data/intelligence/use-veto-live";
import { useI18n } from "@/lib/i18n";
import { IntelligenceAtlas } from "./intelligence-atlas";
import "./atlas-gateway.css";

function statusLabel(status: string, ru: boolean) {
  const key = status.toUpperCase();
  if (key === "LIVE" || key === "OBSERVED") return ru ? "Живой контекст" : "Live context";
  if (key === "DEGRADED" || key === "STALE") return ru ? "Обновляется" : "Refreshing";
  if (key === "CONNECTING") return ru ? "Подключается" : "Connecting";
  if (key === "OFFLINE" || key === "UNAVAILABLE") return ru ? "Пока недоступно" : "Not available yet";
  return status.replaceAll("_", " ");
}
function decisionLabel(state: string, ru: boolean) {
  if (state === "ENTER_LONG") return ru ? "Допуск Long" : "Long admitted";
  if (state === "ENTER_SHORT") return ru ? "Допуск Short" : "Short admitted";
  if (state === "WAIT") return ru ? "Ждать" : "Wait";
  if (state === "VETO") return ru ? "Не входить" : "Do not enter";
  return ru ? "Решение формируется" : "Decision forming";
}

function statusTone(status: string): "pos" | "warn" | "neg" | "neutral" {
  if (status === "LIVE" || status === "OBSERVED") return "pos";
  if (status === "DEGRADED" || status === "STALE" || status === "CONNECTING") return "warn";
  if (status === "OFFLINE" || status === "UNAVAILABLE") return "neg";
  return "neutral";
}

function compactTime(value: string | null | undefined, ru: boolean) {
  if (!value) return "—";
  const parsed = Date.parse(value);
  if (!Number.isFinite(parsed)) return "—";
  return new Date(parsed).toLocaleTimeString(ru ? "ru-RU" : "en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
    timeZone: "UTC",
  });
}

function coverage(detail: string | null | undefined) {
  const match = detail?.match(/([0-9]+(?:\.[0-9]+)?)%/);
  return match?.[1] ? Number(match[1]) : null;
}

export function AtlasGateway() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const [symbol, setSymbol] = useState("BTC");
  const source = useProductContext(symbol);
  const health = useDataHealth();
  const radar = useDecisionRadar();

  // The rich geographic/capital projection is an optional layer. Once it is backed by
  // verified producers, keep using the existing interactive Atlas automatically.
  if (source.context) return <IntelligenceAtlas />;

  const contextRows = health.rows
    .filter((row) => row.dataset === "context")
    .slice()
    .sort((a, b) => a.instrument_id.localeCompare(b.instrument_id));
  const liveRows = contextRows.filter((row) => row.effectiveStatus === "LIVE");
  const selected =
    contextRows.find((row) => row.instrument_id.toUpperCase() === symbol.toUpperCase()) ?? null;
  const selectedDecision = radar.bySymbol[symbol]?.state ?? "UNAVAILABLE";
  const selectedCoverage = coverage(selected?.detail);

  return (
    <div className="atlas-truth">
      <section className="atlas-truth__hero">
        <div className="atlas-truth__hero-copy">
          <div className="veto-kicker">VETO / INTELLIGENCE ATLAS</div>
          <h1>{ru ? "Контекст жив. Проекции — только когда наблюдаются." : "Context is live. Projections only when observed."}</h1>
          <p>
            {ru
              ? "Atlas больше не смешивает отсутствие географической/flow-проекции с отсутствием контекста. Canonical macro, positioning и event coverage продолжают наблюдаться независимо."
              : "Atlas no longer confuses a missing geographic/flow projection with missing context. Canonical macro, positioning and event coverage remain independently observed."}
          </p>
        </div>
        <div className="atlas-truth__hero-status">
          <span>{ru ? "CANONICAL CONTEXT" : "CANONICAL CONTEXT"}</span>
          <strong>{liveRows.length}/{contextRows.length || "—"}</strong>
          <small>{ru ? "активов с живым контекстом" : "assets with live context"}</small>
          <Tag tone={liveRows.length && liveRows.length === contextRows.length ? "pos" : "warn"}>
            {statusLabel(health.transport,ru)}
          </Tag>
        </div>
      </section>

      <section className="atlas-truth__selected">
        <div className="atlas-truth__selected-main">
          <label>
            <span>{ru ? "АКТИВ" : "ASSET"}</span>
            <select value={symbol} onChange={(event) => setSymbol(event.target.value)}>
              {radar.snapshots.map((snapshot) => (
                <option key={snapshot.symbol} value={snapshot.symbol}>{snapshot.symbol}</option>
              ))}
            </select>
          </label>
          <div className="atlas-truth__asset">
            <AssetMark symbol={symbol} size={34} />
            <div>
              <strong>{symbol}</strong>
              <span>{decisionLabel(selectedDecision,ru)}</span>
            </div>
          </div>
        </div>
        <div className="atlas-truth__selected-metrics">
          <div>
            <span>{ru ? "КОНТЕКСТ" : "CONTEXT"}</span>
            <strong>{statusLabel(selected?.effectiveStatus ?? "UNAVAILABLE",ru)}</strong>
          </div>
          <div>
            <span>{ru ? "ПОКРЫТИЕ" : "COVERAGE"}</span>
            <strong>{selectedCoverage == null ? "—" : `${Math.round(selectedCoverage)}%`}</strong>
          </div>
          <div>
            <span>{ru ? "ПОСЛЕДНЕЕ НАБЛЮДЕНИЕ" : "LAST OBSERVED"}</span>
            <strong>{compactTime(selected?.observed_at, ru)}</strong>
            <small>UTC</small>
          </div>
        </div>
        <p className="atlas-truth__detail">
          <RadioTower />
          {selected?.detail ?? (ru ? "Canonical context observation недоступно." : "Canonical context observation unavailable.")}
        </p>
      </section>

      <section className="atlas-truth__projection-grid">
        <article className="atlas-truth__projection">
          <div className="atlas-truth__projection-head">
            <Globe2 />
            <div>
              <span>WORLD EVENT MAP</span>
              <strong>{ru ? "Проекция ещё не подключена" : "Projection not connected yet"}</strong>
            </div>
            <Tag tone="neutral">{ru ? "ОТДЕЛЬНЫЙ СЛОЙ" : "SEPARATE LAYER"}</Tag>
          </div>
          <p>
            {ru
              ? "Canonical context LIVE, но producer с проверенными координатами мировых событий ещё не публикует Atlas read model. Карта не рисуется из новостей или внутренних сигналов автоматически."
              : "Canonical context is LIVE, but a producer with verified world-event coordinates does not yet publish an Atlas read model. The map is not synthesized from news or internal signals."}
          </p>
          <dl>
            <div><dt>{ru ? "Последнее подтверждение" : "Last verified"}</dt><dd>—</dd></div>
            <div><dt>{ru ? "Наблюдаемые источники" : "Observed sources"}</dt><dd>0</dd></div>
            <div><dt>{ru ? "Состояние" : "State"}</dt><dd>{ru ? "Ждём verified producer с координатами" : "Waiting for a verified geospatial producer"}</dd></div>
          </dl>
        </article>

        <article className="atlas-truth__projection">
          <div className="atlas-truth__projection-head">
            <Network />
            <div>
              <span>CAPITAL FLOW GRAPH</span>
              <strong>{ru ? "Проекция ещё не подключена" : "Projection not connected yet"}</strong>
            </div>
            <Tag tone="neutral">{ru ? "ОТДЕЛЬНЫЙ СЛОЙ" : "SEPARATE LAYER"}</Tag>
          </div>
          <p>
            {ru
              ? "VETO не трактует внутренние regime/capital оценки как наблюдаемый межклассовый поток. Граф появится только после отдельного verified flow producer."
              : "VETO does not treat internal regime/capital assessments as observed cross-asset flows. The graph appears only after a dedicated verified flow producer is connected."}
          </p>
          <dl>
            <div><dt>{ru ? "Последнее подтверждение" : "Last verified"}</dt><dd>—</dd></div>
            <div><dt>{ru ? "Наблюдаемые связи" : "Observed edges"}</dt><dd>0</dd></div>
            <div><dt>{ru ? "Состояние" : "State"}</dt><dd>{ru ? "Ждём отдельный verified flow producer" : "Waiting for a verified capital-flow producer"}</dd></div>
          </dl>
        </article>
      </section>

      <section className="atlas-truth__universe">
        <div className="atlas-truth__universe-head">
          <div>
            <Database />
            <div>
              <span>{ru ? "CANONICAL CONTEXT UNIVERSE" : "CANONICAL CONTEXT UNIVERSE"}</span>
              <strong>{ru ? "Что VETO реально наблюдает сейчас" : "What VETO actually observes now"}</strong>
            </div>
          </div>
          <Link to="/app">
            {ru ? "Решения" : "Decisions"}
            <ArrowUpRight />
          </Link>
        </div>
        <div className="atlas-truth__rows">
          {contextRows.map((row) => {
            const decision = radar.bySymbol[row.instrument_id]?.state ?? "UNAVAILABLE";
            return (
              <button
                type="button"
                key={`${row.dataset}:${row.instrument_id}`}
                onClick={() => setSymbol(row.instrument_id)}
                data-selected={row.instrument_id === symbol}
              >
                <AssetMark symbol={row.instrument_id} size={24} />
                <strong>{row.instrument_id}</strong>
                <Tag tone={statusTone(row.effectiveStatus)}>{statusLabel(row.effectiveStatus,ru)}</Tag>
                <span>{decisionLabel(decision,ru)}</span>
                <small>{compactTime(row.observed_at, ru)} UTC</small>
              </button>
            );
          })}
        </div>
      </section>

      <footer className="atlas-truth__footer">
        <Activity />
        <span>{ru ? "Atlas добавляет контекст к решению, но сам не разрешает сделку." : "Atlas adds context to a decision but never authorizes a trade by itself."}</span>
      </footer>
    </div>
  );
}
