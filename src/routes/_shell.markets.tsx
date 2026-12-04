import { useEffect, useMemo, useState } from "react";
import "@/components/public/public-live-v2.css";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowUpRight, Bot, Search, ShieldAlert, Star, Terminal } from "lucide-react";
import {
  ASSET_CATALOG,
  ASSET_CLASSES,
  ASSETS,
  type AssetClass,
  type AssetDefinition,
} from "@/domain/asset-catalog";
import { matchesResearchAsset, researchAssetClass, researchInstrument, researchInstrumentLabel } from "@/domain/veto-global-instrument-registry";
import { AssetIdentity, AssetMark } from "@/components/shared/asset-identity";
import {
  DecisionHero,
  DecisionProofPanel,
  DecisionPulse,
  DecisionStatus,
  priceLabel,
  scoreLabel,
} from "@/components/command/decision-experience";
import { useDecisionRadar, useDecisionPulse } from "@/data/intelligence/use-veto-live";
import { CommandMarketTrace } from "@/components/command/command-market-trace";
import { useAssetObservations, type AssetObservation } from "@/data/market/use-asset-observations";
import { MarketStateStrip } from "@/components/markets/market-state-strip";
import { MarketEvidenceTransport } from "@/components/markets/market-evidence-transport";
import { CanonicalMarketMatrix } from "@/components/markets/canonical-market-matrix";
import { RegimeEvolution } from "@/components/markets/regime-evolution";
import { ResearchFlowBeacon } from "@/components/research/research-flow-beacon";
import { EvidenceAtlas } from "@/components/command/evidence-atlas";
import { VenueReliabilityMatrix } from "@/components/markets/venue-reliability-matrix";
import { VenueHealthIncidents } from "@/components/markets/venue-health-incidents";
import { VetoGlobalMarketResearchDesk } from "@/components/markets/veto-multi-asset-research";
import { useI18n } from "@/lib/i18n";
import { chartsProductSite } from "@/lib/veto-charts-public-seo";
import { VetoMarketEnergy } from "@/components/markets/veto-market-energy";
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
  if (value === null || !Number.isFinite(value))
    return observationStateLabel(observation.state, ru);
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
  const commercialHref = (path: string) => locale === "en" ? path : `${path}?lang=${encodeURIComponent(locale)}`;
  const [activeClass, setActiveClass] = useState<"all" | AssetClass | "etfs">("all");
  const [query, setQuery] = useState("");
  const { symbol: selected, setSymbol: setSelected } = useActiveAsset();
  const [watchlist, setWatchlist] = useState<string[]>([]);
  const [onlyWatched, setOnlyWatched] = useState(false);
  const [infrastructure, setInfrastructure] = useState(false);
  const [researchOpen, setResearchOpen] = useState(false);
  const radar = useDecisionRadar();
  const observations = useAssetObservations();
  const events = useDecisionPulse(radar.snapshots);
  // Only the existing public AI pilot supports these exact instruments. Never silently fall back to BTC.
  const aiPilotAsset = selected === "BTC" || selected === "ETH" || selected === "SOL" ? selected : null;
  const aiResearchHref = aiPilotAsset ? `/veto-ai?symbol=${encodeURIComponent(aiPilotAsset)}${locale === "en" ? "" : `&lang=${encodeURIComponent(locale)}`}` : null;
  const candidateSnapshot = radar.bySymbol[selected];
  const selectedSnapshot = candidateSnapshot?.symbol===selected?candidateSnapshot:null;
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
          (activeClass === "all" || researchAssetClass(asset) === activeClass) &&
          (!onlyWatched || watchlist.includes(asset.symbol)) &&
          matchesResearchAsset(asset, query),
      ),
    [activeClass, query, onlyWatched, watchlist],
  );
  return (
    <div className="veto-observatory markets-workspace">
      <section className="markets-command-deck">
        <div className="markets-command-deck__copy">
          <div className="observatory-label">VETO / GLOBAL MARKETS</div>
          <h1>{ru ? "Радар решений по всем рынкам." : "Decision radar across global markets."}</h1>
          <p>
            {ru
              ? "Сначала решение и качество доказательств. Потом цена. VETO показывает, где есть наблюдаемая асимметрия, а где капитал лучше не допускать."
              : "Decision and evidence quality first. Price second. VETO shows where asymmetry is observable and where capital should stay out."}
          </p>
        </div>
        <div className="market-scope">
          <span>
            <strong>{ASSET_CATALOG.length}</strong>
            {ru ? "активов" : "assets"}
          </span>
          <span>
            <strong>{ASSET_CLASSES.length + 1}</strong>
            {ru ? "классов" : "classes"}
          </span>
          <span>
            <strong>{liveCount.toString().padStart(2, "0")}</strong>
            {ru ? "live решений" : "live decisions"}
          </span>
        </div>
      </section>

      <nav className="veto-markets-waypoints" aria-label={ru ? "Разделы рыночного терминала" : "Markets terminal sections"}>
        <a href="#veto-markets-decision"><span>01</span>{ru ? "Решение" : "Decision"}</a>
        <a href="#veto-markets-radar"><span>02</span>{ru ? "Все активы" : "All assets"}</a>
        {chartsProductSite && <a href="#veto-markets-energy">{ru ? "Энергетика" : "Energy"}</a>}
        <a href="#veto-markets-context"><span>03</span>{ru ? "Макроконтекст" : "Cross-asset context"}</a>
        <a href="#veto-markets-research"><span>04</span>{ru ? "Исследования" : "Research & evidence"}</a>
        {["BTC", "ETH", "SOL"].includes(selected) && <Link to="/scalp" search={{ symbol: selected, venue: "hyperliquid" }}>
          {ru ? "Поток сделок" : "Order flow"} <ArrowUpRight size={14} aria-hidden="true" />
        </Link>}
      </nav>
      <VetoGlobalMarketResearchDesk ru={ru} />
      {chartsProductSite && <VetoMarketEnergy ru={ru} />}

      <section className="markets-universe-console">
        <div className="markets-universe-console__label">
          <span>{ru ? "FEATURED UNIVERSE" : "FEATURED UNIVERSE"}</span>
          <small>{ru ? "Выбранный актив управляет featured decision" : "Selected asset drives the featured decision"}</small>
        </div>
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
      </section>

      {selectedSnapshot ? <>
      <MarketEvidenceTransport snapshot={selectedSnapshot} transport={radar.markets.connection} runtime={radar.safety.runtime} safety={radar.safety.status} admission={radar.admission.status}/>

      <div id="veto-markets-decision" className="markets-command-stage">
        <DecisionHero snapshot={selectedSnapshot} />
        <aside className="markets-command-stage__rail">
          <DecisionProofPanel snapshot={selectedSnapshot} />
          <section
            className="markets-next-actions markets-next-actions--rail"
            aria-label={ru ? "Следующий шаг решения" : "Next decision step"}
          >
            {chartsProductSite ? <>
              <a href={commercialHref("/veto-charts")} className="group"><span className="markets-next-actions__icon"><Terminal className="size-4" /></span><span className="min-w-0 flex-1"><strong>{ru ? "Открыть терминал" : "Open trading terminal"}</strong><small>{ru ? "Графики и рыночные сценарии" : "Charts and market scenarios"}</small></span><ArrowUpRight /></a>
              {aiResearchHref && <a href={aiResearchHref} className="group is-agent"><span className="markets-next-actions__icon"><Bot className="size-4" /></span><span className="min-w-0 flex-1"><strong>{ru ? "Спросить VETO AI" : "Ask VETO AI"}</strong><small>{aiPilotAsset} · {ru ? "Исследование закрытых свечей (1ч)" : "Closed-candle research (1h)"}</small></span><ArrowUpRight /></a>}
              <a href={commercialHref("/portfolio")} className="group"><span className="markets-next-actions__icon"><ShieldAlert className="size-4" /></span><span className="min-w-0 flex-1"><strong>{ru ? "Портфель и риски" : "Portfolio & risk"}</strong><small>{ru ? "Капитал и сценарии" : "Capital and scenarios"}</small></span><ArrowUpRight /></a>
              <a href={commercialHref("/charts-bots")} className="group is-agent"><span className="markets-next-actions__icon"><Bot className="size-4" /></span><span className="min-w-0 flex-1"><strong>VETO Bots</strong><small>{ru ? "Стратегии и тестирование" : "Strategies and testing"}</small></span><ArrowUpRight /></a>
            </> : <><Link
              to="/terminal/$symbol"
              params={{ symbol: selected }}
              className="group"
            >
              <span className="markets-next-actions__icon">
                <Terminal className="size-4" />
              </span>
              <span className="min-w-0 flex-1">
                <strong>{ru ? "Проверить сделку" : "Review trade"}</strong>
                <small>{selected} · admission + execution context</small>
              </span>
              <ArrowUpRight />
            </Link>
            <Link to="/risk" className="group">
              <span className="markets-next-actions__icon">
                <ShieldAlert className="size-4" />
              </span>
              <span className="min-w-0 flex-1">
                <strong>{ru ? "Risk Gate" : "Risk Gate"}</strong>
                <small>{ru ? "Лимиты · exposure · hard vetoes" : "Limits · exposure · hard vetoes"}</small>
              </span>
              <ArrowUpRight />
            </Link>
            <Link to="/bots" className="group is-agent">
              <span className="markets-next-actions__icon">
                <Bot className="size-4" />
              </span>
              <span className="min-w-0 flex-1">
                <strong>VETO Agent</strong>
                <small>{ru ? "Authority · paper execution · kill switch" : "Authority · paper execution · kill switch"}</small>
              </span>
              <ArrowUpRight />
            </Link></>}
          </section>
        </aside>
      </div>

      <div className="veto-now-stage__chart markets-featured-chart">
        <CommandMarketTrace symbol={selectedSnapshot.symbol} />
      </div>
      </> : <section id="veto-markets-decision" role="status" className="markets-command-stage"><p>{selected} · {ru?"Подтверждённый снимок решения для выбранного актива недоступен. Выберите другой инструмент или используйте исследовательский каталог.":"No decision snapshot for the selected instrument. Choose another instrument or use the research catalog."}</p></section>}

      <section id="veto-markets-radar" className="radar-section" aria-label="Global Decision Radar">
        <div className="radar-toolbar">
          <div>
            <h2>{ru ? "Глобальный радар активов" : "Global Decision Radar"}</h2>
            <p>
              {ru
                ? "Найдите актив. Посмотрите, что известно."
                : "Find an asset. See what is known."}
            </p>
          </div>
          <label className="radar-search">
            <Search />
            <input
              type="search"
              autoComplete="off"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={ru ? "Тикер, компания или биржа…" : "Symbol, company or exchange…"}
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
          <button type="button" aria-pressed={activeClass === "etfs"} onClick={() => setActiveClass("etfs")}>
            {ru ? "ETF и биржевые продукты" : "ETFs & ETPs"}
          </button>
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
        <div className="veto-markets-results" role="status" aria-live="polite">
          <span>
            {ru ? "Найдено" : "Showing"} <strong>{visible.length}</strong> / {ASSET_CATALOG.length}
            <span className="veto-markets-results__qualification">{ru ? " · наблюдения не означают торговый допуск" : " · observations are not trade authority"}</span>
          </span>
          {(query || activeClass !== "all" || onlyWatched) ? (
            <button type="button" onClick={() => { setQuery(""); setActiveClass("all"); setOnlyWatched(false); }}>
              {ru ? "Сбросить фильтры" : "Clear filters"}
            </button>
          ) : null}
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
                <th
                  className="radar-hide-mobile"
                  aria-label={ru ? "Открыть актив" : "Open asset"}
                />
              </tr>
            </thead>
            <tbody>
              {visible.map((item) => {
                const instrument = researchInstrument(item);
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
                          {instrument && <small className="vgm-result-identity">{researchInstrumentLabel(instrument, ru)}</small>}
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
                          {snapshot.confidence == null
                            ? snapshot.dataStatus
                            : scoreLabel(snapshot.confidence)}
                          {snapshot.confidence != null ? <small>/100</small> : null}
                        </span>
                      ) : (
                        <span className="radar-confidence">
                          {observationEvidenceLabel(observation!, ru)}
                        </span>
                      )}
                    </td>
                    <td className="radar-hide-mobile radar-hide-medium">
                      <span className="radar-class">{instrument ? researchInstrumentLabel(instrument, ru).split(" · ")[0] : classLabel(item, ru)}</span>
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
          <div className="radar-empty" role="status">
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
            {ru
              ? "Статусы и свежесть зависят от каждого источника · отсутствие котировки не подменяется числом"
              : "Status and freshness are source-specific · missing quotes are never replaced with prices"}
          </span>
        </footer>
      </section>
      <section
        id="veto-markets-context"
        className="market-context-ribbon"
        aria-label={ru ? "Cross-asset context" : "Cross-asset context"}
      >
        <div className="market-context-ribbon__head">
          <div>
            <span>{ru ? "CROSS-ASSET CONTEXT" : "CROSS-ASSET CONTEXT"}</span>
            <strong>{ru ? "Что сейчас влияет на риск" : "What is shaping risk now"}</strong>
          </div>
          <small>
            {ru
              ? "официальные наблюдения · не торговые сигналы"
              : "official observations · not trade signals"}
          </small>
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
                <em data-state={observation.state}>
                  {observationStateLabel(observation.state, ru)}
                </em>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <details
        id="veto-markets-research"
        className="veto-markets-research-drawer"
        onToggle={(event) => setResearchOpen(event.currentTarget.open)}
      >
        <summary>
          <span>
            <small>DEEP INTELLIGENCE / RESEARCH</small>
            <strong>{ru ? "Матрица рынка, режимы, доказательства и история" : "Market matrix, regimes, evidence and history"}</strong>
            <em>{ru ? "Дополнительные исследования — отдельно от текущего торгового допуска" : "Detailed research, separate from current trading admission"}</em>
          </span>
          <span className="veto-markets-research-drawer__action">
            {ru ? "Открыть анализ" : "Explore evidence"} <ArrowUpRight size={16} aria-hidden="true" />
          </span>
        </summary>
        {researchOpen && selectedSnapshot ? (
          <div className="veto-markets-research-drawer__content">
            <CanonicalMarketMatrix selected={selectedSnapshot.symbol} onSelect={setSelected} />
            <RegimeEvolution symbol={selectedSnapshot.symbol} />
            <ResearchFlowBeacon compact />
            <EvidenceAtlas snapshots={radar.snapshots} selected={selectedSnapshot.symbol} onSelect={setSelected} events={events} />
            <div className="veto-markets-research-drawer__timeline">
              <DecisionPulse events={events} live={liveCount > 0} />
            </div>
          </div>
        ) : researchOpen ? <p role="status">{ru?"Нет снимка выбранного актива.":"Selected asset snapshot unavailable."}</p> : null}
      </details>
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
