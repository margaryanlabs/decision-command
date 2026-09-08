import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowUpRight, Search, Star } from "lucide-react";
import {
  ASSET_CATALOG,
  ASSET_CLASSES,
  coverageLabel,
  type AssetClass,
  type AssetDefinition,
} from "@/domain/asset-catalog";
import { AssetIdentity, AssetMark } from "@/components/shared/asset-identity";
import { VetoGlyph } from "@/components/shared/veto-glyph";
import {
  DecisionHero,
  DecisionPulse,
  DecisionStatus,
  priceLabel,
  scoreLabel,
} from "@/components/command/decision-experience";
import { useDecisionRadar, useDecisionPulse } from "@/data/intelligence/use-veto-live";
import { useCrossAssetQuotes } from "@/data/market/use-cross-asset-quotes";
import { MarketStateStrip } from "@/components/markets/market-state-strip";
import { VenueReliabilityMatrix } from "@/components/markets/venue-reliability-matrix";
import { VenueHealthIncidents } from "@/components/markets/venue-health-incidents";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/_shell/markets")({
  head: () => ({
    meta: [
      { title: "VETO Markets — Global Decision Radar" },
      {
        name: "description",
        content:
          "One evidence-backed decision view across global markets. Original asset identities, market safety and real engine observations.",
      },
    ],
  }),
  component: MarketsPage,
});

function MarketsPage() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const [activeClass, setActiveClass] = useState<"all" | AssetClass>("all");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState("BTC");
  const [watchlist, setWatchlist] = useState<string[]>([]);
  const [onlyWatched, setOnlyWatched] = useState(false);
  const [infrastructure, setInfrastructure] = useState(false);
  const radar = useDecisionRadar();
  const referenceQuotes = useCrossAssetQuotes();
  const events = useDecisionPulse(radar.snapshots);
  const selectedSnapshot = radar.bySymbol[selected] ?? radar.snapshots[0]!;
  const liveCount = radar.snapshots.filter((snapshot) => snapshot.isLive).length;
  const pricedCount = new Set([
    ...radar.snapshots.filter((snapshot) => snapshot.price != null).map((snapshot) => snapshot.symbol),
    ...referenceQuotes.rows.map((quote) => quote.symbol),
  ]).size;
  useEffect(() => {
    try {
      const stored: unknown = JSON.parse(localStorage.getItem("veto:asset-watchlist:v1") ?? "[]");
      if (Array.isArray(stored))
        setWatchlist(
          stored.filter(
            (item): item is string =>
              typeof item === "string" && ASSET_CATALOG.some((asset) => asset.symbol === item),
          ),
        );
    } catch {
      /* A watchlist cannot affect decisions. */
    }
  }, []);
  const toggleWatch = (symbol: string) => {
    setWatchlist((current) => {
      const next = current.includes(symbol)
        ? current.filter((item) => item !== symbol)
        : [...current, symbol];
      try {
        localStorage.setItem("veto:asset-watchlist:v1", JSON.stringify(next));
      } catch {
        /* Optional preference. */
      }
      return next;
    });
  };
  const visible = useMemo(
    () =>
      ASSET_CATALOG.filter(
        (asset) =>
          (activeClass === "all" || asset.assetClass === activeClass) &&
          (!onlyWatched || watchlist.includes(asset.symbol)) &&
          (asset.symbol + " " + asset.name).toLowerCase().includes(query.trim().toLowerCase()),
      ),
    [activeClass, query, onlyWatched, watchlist],
  );
  return (
    <div className="veto-observatory">
      <section className="markets-masthead">
        <div>
          <div className="observatory-label">VETO / GLOBAL MARKETS</div>
          <h1>
            {ru ? (
              <>
                Смотрите шире.
                <br />
                <span>Решайте точнее.</span>
              </>
            ) : (
              <>
                A wider perspective.
                <br />
                <span>A clearer decision.</span>
              </>
            )}
          </h1>
          <p>
            {ru
              ? "Все рынки в одной системе. Текущие решения, источники и ограничения — в поле зрения."
              : "Every market in one system. Current decisions, evidence and risk boundaries in view."}
          </p>
          <div className="market-scope">
            <span>
              <strong>{ASSET_CATALOG.length}</strong>
              {ru ? "активов в каталоге" : "assets in the catalog"}
            </span>
            <span>
              <strong>{ASSET_CLASSES.length}</strong>
              {ru ? "классов активов" : "asset classes"}
            </span>
            <span>
              <strong>{pricedCount.toString().padStart(2, "0")}</strong>
              {ru ? "активов с ценой" : "assets with a quote"}
            </span>
            <span>
              <strong>{liveCount.toString().padStart(2, "0")}</strong>
              {ru ? "подтверждённых решений" : "observed decisions"}
            </span>
          </div>
        </div>
        <MarketConstellation />
      </section>
      <div
        className="workspace-asset-tabs"
        role="group"
        aria-label={ru ? "Актив на главном экране" : "Featured asset"}
      >
        {radar.snapshots.map((item) => (
          <button
            key={item.symbol}
            type="button"
            aria-pressed={selected === item.symbol}
            onClick={() => setSelected(item.symbol)}
          >
            <AssetMark symbol={item.symbol} size={24} />
            <strong>{item.symbol}</strong>
            <span>{priceLabel(item.price, ru)}</span>
          </button>
        ))}
      </div>
      <div className="decision-workspace-grid">
        <DecisionHero snapshot={selectedSnapshot} />
        <DecisionPulse events={events} live={liveCount > 0} />
      </div>
      <section className="radar-section" aria-label="Global Decision Radar">
        <div className="radar-toolbar">
          <div>
            <h2>Global Decision Radar</h2>
            <p>
              {ru
                ? "Найдите актив. Цена может быть доступна раньше, чем VETO decision authority."
                : "Find an asset. A reference quote may be available before VETO decision authority."}
            </p>
          </div>
          <label className="radar-search">
            <Search />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={ru ? "Тикер или название…" : "Symbol or company…"}
              aria-label={ru ? "Поиск актива" : "Search assets"}
            />
          </label>
        </div>
        <div
          className="radar-filters"
          role="group"
          aria-label={ru ? "Класс активов" : "Asset class"}
        >
          <button
            type="button"
            aria-pressed={activeClass === "all"}
            onClick={() => setActiveClass("all")}
          >
            {ru ? "Все рынки" : "All markets"}
          </button>
          {ASSET_CLASSES.map((item) => (
            <button
              type="button"
              key={item.id}
              aria-pressed={activeClass === item.id}
              onClick={() => setActiveClass(item.id)}
            >
              {ru ? item.ru : item.en}
            </button>
          ))}
          <button
            className="watchlist-filter"
            type="button"
            aria-pressed={onlyWatched}
            onClick={() => setOnlyWatched((current) => !current)}
          >
            <Star />
            {ru ? "Избранное" : "Watchlist"}
            {watchlist.length ? " · " + watchlist.length : ""}
          </button>
        </div>
        {visible.length ? (
          <table className="radar-table">
            <thead>
              <tr>
                <th>{ru ? "Актив" : "Asset"}</th>
                <th>{ru ? "Цена / изменение" : "Price / change"}</th>
                <th>{ru ? "Статус" : "Status"}</th>
                <th className="radar-hide-mobile">Evidence</th>
                <th className="radar-hide-mobile radar-hide-medium">{ru ? "Класс" : "Class"}</th>
                <th
                  className="radar-hide-mobile"
                  aria-label={ru ? "Открыть актив" : "Open asset"}
                />
              </tr>
            </thead>
            <tbody>
              {visible.map((item) => {
                const snapshot = radar.bySymbol[item.symbol];
                const reference = referenceQuotes.bySymbol[item.symbol];
                const price = snapshot?.price ?? reference?.price ?? null;
                const change = snapshot?.change24h ?? reference?.changePercent ?? null;
                return (
                  <tr key={item.symbol} className={item.symbol === selected ? "is-selected" : ""}>
                    <td>
                      <div className="radar-asset-cell">
                        <button
                          className="watch-star"
                          type="button"
                          aria-pressed={watchlist.includes(item.symbol)}
                          aria-label={
                            (watchlist.includes(item.symbol)
                              ? ru
                                ? "Убрать из избранного: "
                                : "Remove from watchlist: "
                              : ru
                                ? "Добавить в избранное: "
                                : "Add to watchlist: ") + item.name
                          }
                          onClick={() => toggleWatch(item.symbol)}
                        >
                          <Star />
                        </button>
                        <Link to="/asset/$symbol" params={{ symbol: item.symbol }}>
                          <AssetIdentity symbol={item.symbol} size={34} />
                        </Link>
                      </div>
                    </td>
                    <td>
                      <div className="radar-price">{priceLabel(price, ru)}</div>
                      <div
                        className={
                          "radar-change " + ((change ?? 0) < 0 ? "is-negative" : "is-positive")
                        }
                      >
                        {change == null ? (
                          <span className="text-muted-foreground">—</span>
                        ) : (
                          (change > 0 ? "+" : "") + change.toFixed(2) + "%"
                        )}
                      </div>
                      {reference && !snapshot ? (
                        <small className="radar-coverage" title={`${reference.providerDate ?? ""} ${reference.providerTime ?? ""}`.trim()}>
                          STOOQ · {ru ? "reference quote" : "reference quote"}
                        </small>
                      ) : null}
                    </td>
                    <td>
                      {snapshot ? (
                        <DecisionStatus state={snapshot.state} small />
                      ) : reference ? (
                        <span className="radar-coverage">MARKET DATA ONLY</span>
                      ) : (
                        <span className="radar-coverage">{coverageLabel(item.coverage, ru)}</span>
                      )}
                    </td>
                    <td className="radar-hide-mobile">
                      {snapshot ? (
                        <span className="radar-confidence">
                          {scoreLabel(snapshot.confidence)}
                          {snapshot.confidence != null ? <small>/100</small> : null}
                        </span>
                      ) : reference ? (
                        <span className="radar-confidence">
                          {ru ? "ЦЕНА" : "QUOTE"}
                          <small> · NO AUTHORITY</small>
                        </span>
                      ) : (
                        <span className="radar-confidence">—</span>
                      )}
                    </td>
                    <td className="radar-hide-mobile radar-hide-medium">
                      <span className="radar-class">{classLabel(item, ru)}</span>
                    </td>
                    <td className="radar-hide-mobile">
                      <Link
                        className="radar-open"
                        to="/asset/$symbol"
                        params={{ symbol: item.symbol }}
                        aria-label={(ru ? "Открыть " : "Open ") + item.name}
                      >
                        <ArrowUpRight />
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <div className="radar-empty">
            {onlyWatched && !watchlist.length
              ? ru
                ? "Добавьте активы в избранное с помощью звезды."
                : "Use the star next to an asset to build your watchlist."
              : ru
                ? "По этому запросу активов нет."
                : "No assets match this search."}
          </div>
        )}
        <footer className="radar-footer">
          <span>
            {visible.length} / {ASSET_CATALOG.length} {ru ? "активов" : "assets"}
          </span>
          <span>
            {referenceQuotes.transport === "LIVE"
              ? `STOOQ MARKET DATA ONLY · ${referenceQuotes.rows.length} observed`
              : referenceQuotes.transport === "CONNECTING"
                ? ru
                  ? "Cross-asset quotes синхронизируются"
                  : "Cross-asset quotes syncing"
                : ru
                  ? "Cross-asset quote source недоступен — decision data не затронуты"
                  : "Cross-asset quote source unavailable — decision data is unaffected"}
          </span>
          <span>{ru ? "Цена ≠ активное решение" : "A quote ≠ a live decision"}</span>
        </footer>
      </section>
      <details
        className="workspace-disclosure"
        onToggle={(event) => setInfrastructure(event.currentTarget.open)}
      >
        <summary>
          {ru
            ? "Источники, состояние рынка и инфраструктура"
            : "Sources, market state & infrastructure"}
        </summary>
        {infrastructure ? (
          <div>
            <MarketStateStrip />
            <VenueReliabilityMatrix />
            <VenueHealthIncidents />
          </div>
        ) : null}
      </details>
    </div>
  );
}
function classLabel(asset: AssetDefinition, ru: boolean) {
  const item = ASSET_CLASSES.find((entry) => entry.id === asset.assetClass);
  return item ? (ru ? item.ru : item.en) : asset.assetClass;
}
function MarketConstellation() {
  const points = [
    { symbol: "BTC", x: 130, y: 25 },
    { symbol: "NVDA", x: 220, y: 79 },
    { symbol: "ETH", x: 212, y: 177 },
    { symbol: "XAU", x: 118, y: 209 },
    { symbol: "AAPL", x: 35, y: 159 },
    { symbol: "SOL", x: 45, y: 65 },
  ];
  return (
    <div className="market-constellation" aria-hidden="true">
      <svg viewBox="0 0 260 240" fill="none">
        <circle cx="130" cy="120" r="88" stroke="currentColor" strokeOpacity=".18" />
        <circle
          cx="130"
          cy="120"
          r="56"
          stroke="currentColor"
          strokeOpacity=".12"
          strokeDasharray="2 5"
        />
        <ellipse
          cx="130"
          cy="120"
          rx="115"
          ry="36"
          transform="rotate(-25 130 120)"
          stroke="currentColor"
          strokeOpacity=".12"
        />
        {points.map((point) => (
          <path
            key={point.symbol}
            d={"M130 120L" + point.x + " " + point.y}
            stroke="currentColor"
            strokeOpacity=".13"
          />
        ))}
      </svg>
      <div className="constellation-center">
        <VetoGlyph name="veto" />
      </div>
      {points.map((point) => (
        <span
          key={point.symbol}
          className="constellation-mark"
          style={{ left: point.x, top: point.y }}
        >
          <AssetMark symbol={point.symbol} size={32} />
        </span>
      ))}
      <div className="constellation-caption">ONE DECISION LANGUAGE</div>
    </div>
  );
}
