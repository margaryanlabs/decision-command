import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowUpRight, Bot, Search, ShieldAlert, Star, Terminal } from "lucide-react";
import {
  ASSET_CATALOG,
  ASSET_CLASSES,
  ASSETS,
  type AssetClass,
  type AssetDefinition,
} from "@/domain/asset-catalog";
import { AssetIdentity, AssetMark } from "@/components/shared/asset-identity";
import { VetoGlyph } from "@/components/shared/veto-glyph";
import {
  DecisionHero,
  DecisionProofPanel,
  DecisionPulse,
  DecisionStatus,
  priceLabel,
  scoreLabel,
} from "@/components/command/decision-experience";
import { useDecisionRadar, useDecisionPulse } from "@/data/intelligence/use-veto-live";
import { useAssetObservations, type AssetObservation } from "@/data/market/use-asset-observations";
import { MarketStateStrip } from "@/components/markets/market-state-strip";
import { VenueReliabilityMatrix } from "@/components/markets/venue-reliability-matrix";
import { VenueHealthIncidents } from "@/components/markets/venue-health-incidents";
import { useI18n } from "@/lib/i18n";
import { useActiveAsset } from "@/lib/active-asset-context";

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

function observationStateLabel(state: AssetObservation["state"], ru: boolean) {
  if (state === "LOADING") return ru ? "Подключаем" : "Connecting";
  if (state === "LIVE") return ru ? "Живой контекст" : "Live context";
  if (state === "STALE") return ru ? "Обновляется" : "Refreshing";
  if (state === "ERROR") return ru ? "Источник недоступен" : "Source unavailable";
  return ru ? "Источник не подключён" : "Source not connected";
}

function observationValueLabel(observation: AssetObservation, ru: boolean) {
  const value = observation.value;
  if (value === null || !Number.isFinite(value)) return observationStateLabel(observation.state, ru);
  if (observation.unit === "usd") return priceLabel(value, ru);
  if (observation.unit === "percent") return `${value.toFixed(2)}%`;
  if (observation.unit === "usd_per_barrel") {
    return `${new Intl.NumberFormat(ru ? "ru-RU" : "en-US", {
      style: "currency",
      currency: "USD",
      maximumFractionDigits: 2,
    }).format(value)}${ru ? " / барр." : " / bbl"}`;
  }
  return new Intl.NumberFormat(ru ? "ru-RU" : "en-US", { maximumFractionDigits: 4 }).format(value);
}

function observationEvidenceLabel(observation: AssetObservation, ru: boolean) {
  if (!observation.provider) return observationStateLabel(observation.state, ru);
  const lineage = observation.seriesId
    ? `${observation.provider.toUpperCase()} · ${observation.seriesId}`
    : observation.provider.toUpperCase();
  return `${observationStateLabel(observation.state, ru)} · ${lineage}`;
}

function MarketsPage() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const [activeClass, setActiveClass] = useState<"all" | AssetClass>("all");
  const [query, setQuery] = useState("");
  const { symbol: selected, setSymbol: setSelected } = useActiveAsset();
  const [watchlist, setWatchlist] = useState<string[]>([]);
  const [onlyWatched, setOnlyWatched] = useState(false);
  const [infrastructure, setInfrastructure] = useState(false);
  const radar = useDecisionRadar();
  const observations = useAssetObservations();
  const events = useDecisionPulse(radar.snapshots);
  const selectedSnapshot = radar.bySymbol[selected] ?? radar.snapshots[0]!;
  const liveCount = radar.snapshots.filter((snapshot) => snapshot.isLive).length;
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
  const contextHighlights = ["SPX", "WTI", "US10Y", "EURUSD", "FEDFUNDS", "USD_BROAD"]
    .map((symbol) => ASSETS[symbol])
    .filter((asset): asset is AssetDefinition => Boolean(asset))
    .map((asset) => ({ asset, observation: observations.forAsset(asset) }));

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
    <div className="veto-observatory markets-workspace">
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
              {ru ? "актив в каталоге" : "assets in the catalog"}
            </span>
            <span>
              <strong>{ASSET_CLASSES.length}</strong>
              {ru ? "классов активов" : "asset classes"}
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
            <span>{item.price === null ? item.priceState : priceLabel(item.price, ru)}</span>
          </button>
        ))}
      </div>
      <div className="decision-workspace-grid">
        <DecisionHero snapshot={selectedSnapshot} />
        <DecisionProofPanel snapshot={selectedSnapshot} />
      </div>

      <section className="grid gap-2 sm:grid-cols-3" aria-label={ru ? "Следующий шаг решения" : "Next decision step"}>
        <Link
          to="/terminal/$symbol"
          params={{ symbol: selected }}
          className="group flex min-h-16 items-center gap-3 rounded-xl border border-white/[.08] bg-white/[.018] px-4 py-3 transition hover:border-white/[.14] hover:bg-white/[.03]"
        >
          <span className="grid size-9 place-items-center rounded-lg border border-primary/15 bg-primary/[.05] text-primary"><Terminal className="size-4" /></span>
          <span className="min-w-0 flex-1"><strong className="block text-xs">{ru ? "Проверить сделку" : "Review trade"}</strong><small className="mt-1 block truncate text-[10px] text-muted-foreground">{selected} · admission + execution context</small></span>
          <ArrowUpRight className="size-3.5 text-muted-foreground transition group-hover:text-foreground" />
        </Link>
        <Link
          to="/risk"
          className="group flex min-h-16 items-center gap-3 rounded-xl border border-white/[.08] bg-white/[.018] px-4 py-3 transition hover:border-white/[.14] hover:bg-white/[.03]"
        >
          <span className="grid size-9 place-items-center rounded-lg border border-primary/15 bg-primary/[.05] text-primary"><ShieldAlert className="size-4" /></span>
          <span className="min-w-0 flex-1"><strong className="block text-xs">{ru ? "Открыть Risk Gate" : "Open Risk Gate"}</strong><small className="mt-1 block text-[10px] text-muted-foreground">{ru ? "Портфель · лимиты · hard vetoes" : "Portfolio · limits · hard vetoes"}</small></span>
          <ArrowUpRight className="size-3.5 text-muted-foreground transition group-hover:text-foreground" />
        </Link>
        <Link
          to="/bots"
          className="group flex min-h-16 items-center gap-3 rounded-xl border border-primary/18 bg-primary/[.035] px-4 py-3 transition hover:border-primary/28 hover:bg-primary/[.055]"
        >
          <span className="grid size-9 place-items-center rounded-lg border border-primary/20 bg-primary/[.07] text-primary"><Bot className="size-4" /></span>
          <span className="min-w-0 flex-1"><strong className="block text-xs">{ru ? "VETO Agent" : "VETO Agent"}</strong><small className="mt-1 block text-[10px] text-muted-foreground">{ru ? "Authority · paper execution · kill switch" : "Authority · paper execution · kill switch"}</small></span>
          <ArrowUpRight className="size-3.5 text-primary" />
        </Link>
      </section>

      <details className="deep-evidence-disclosure markets-live-detail">
        <summary>
          <span>{ru ? "Как меняется решение" : "Decision history"}</span>
          <small>{ru ? "Открыть live pulse" : "Open live pulse"}</small>
        </summary>
        <div className="deep-evidence-stack">
          <DecisionPulse events={events} live={liveCount > 0} />
        </div>
      </details>
      <section className="market-context-ribbon" aria-label={ru ? "Cross-asset context" : "Cross-asset context"}>
        <div className="market-context-ribbon__head">
          <div>
            <span>{ru ? "CROSS-ASSET CONTEXT" : "CROSS-ASSET CONTEXT"}</span>
            <strong>{ru ? "Что сейчас влияет на риск" : "What is shaping risk now"}</strong>
          </div>
          <small>{ru ? "официальные наблюдения · не торговые сигналы" : "official observations · not trade signals"}</small>
        </div>
        <div className="market-context-ribbon__grid">
          {contextHighlights.map(({ asset, observation }) => (
            <Link key={asset.symbol} to="/asset/$symbol" params={{ symbol: asset.symbol }}>
              <AssetMark symbol={asset.symbol} size={28} />
              <span>
                <strong>{asset.symbol}</strong>
                <small>{asset.name}</small>
              </span>
              <div>
                <b>{observationValueLabel(observation, ru)}</b>
                <em data-state={observation.state}>{observationStateLabel(observation.state, ru)}</em>
              </div>
            </Link>
          ))}
        </div>
      </section>
      <section className="radar-section" aria-label="Global Decision Radar">
        <div className="radar-toolbar">
          <div>
            <h2>Global Decision Radar</h2>
            <p>{ru ? "Найдите актив. Посмотрите, что известно." : "Find an asset. See what is known."}</p>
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
        <div className="radar-filters" role="group" aria-label={ru ? "Класс активов" : "Asset class"}>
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
                <th>{ru ? "Цена / состояние" : "Price / state"}</th>
                <th>{ru ? "Решение" : "Decision"}</th>
                <th className="radar-hide-mobile">Evidence</th>
                <th className="radar-hide-mobile radar-hide-medium">{ru ? "Класс" : "Class"}</th>
                <th className="radar-hide-mobile" aria-label={ru ? "Открыть актив" : "Open asset"} />
              </tr>
            </thead>
            <tbody>
              {visible.map((item) => {
                const snapshot = radar.bySymbol[item.symbol];
                const observation = snapshot ? null : observations.forAsset(item);
                const price = snapshot
                  ? snapshot.price === null
                    ? snapshot.priceState
                    : priceLabel(snapshot.price, ru)
                  : observationValueLabel(observation!, ru);
                const state = snapshot?.priceState ?? observation!.state;
                const change = snapshot?.change24h ?? observation?.change24h ?? null;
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
                      <div className="radar-price">{price}</div>
                      <div
                        className={
                          "radar-change " +
                          (change === null ? "" : change < 0 ? "is-negative" : "is-positive")
                        }
                      >
                        {change === null
                          ? state
                          : `${change > 0 ? "+" : ""}${change.toFixed(2)}% · ${state}`}
                      </div>
                    </td>
                    <td>
                      {snapshot ? (
                        <DecisionStatus state={snapshot.state} small />
                      ) : (
                        <span className="radar-coverage">
                          {observationStateLabel(observation!.state, ru)}
                        </span>
                      )}
                    </td>
                    <td className="radar-hide-mobile">
                      {snapshot ? (
                        <span className="radar-confidence">
                          {snapshot.confidence == null ? snapshot.dataStatus : scoreLabel(snapshot.confidence)}
                          {snapshot.confidence != null ? <small>/100</small> : null}
                        </span>
                      ) : (
                        <span className="radar-confidence">{observationEvidenceLabel(observation!, ru)}</span>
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
          <span>{ru ? "10 crypto — live decisions · остальные рынки — проверенный context" : "10 crypto assets — live decisions · other markets — verified context"}</span>
        </footer>
      </section>
      <details
        className="workspace-disclosure"
        onToggle={(event) => setInfrastructure(event.currentTarget.open)}
      >
        <summary>
          {ru ? "Источники, состояние рынка и инфраструктура" : "Sources, market state & infrastructure"}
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
