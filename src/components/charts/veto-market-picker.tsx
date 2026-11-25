import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search, Star, WifiOff, X } from "lucide-react";
import { VetoCryptoLogo } from "./veto-crypto-logo";
import "./veto-market-picker-professional.css";
import type {
  ChartCatalogSourceStatus, ChartMarketCatalog,
} from "@/data/market/market-intelligence";
import {
  FALLBACK_MARKETS, marketDisplayName, resolveVerifiedSelectedMarket, selectMarketPickerResults, type VetoMarket,
} from "@/domain/veto-market-catalog";

const FAV_KEY = "veto-chart-market-favorites-v1";
const RECENT_KEY = "veto-chart-market-recent-v1";
const MAX_FAVORITES = 30;
const MAX_RECENT = 12;

type MarketClassFilter = "all" | "crypto" | "equity" | "index" | "commodity" | "hip3";
const marketClassFilters: readonly MarketClassFilter[] = [
  "all", "crypto", "equity", "index", "commodity", "hip3",
];
function marketClass(market: VetoMarket): Exclude<MarketClassFilter, "all"> {
  return market.assetClass ?? (market.dex ? "hip3" : "crypto");
}
function className(market: VetoMarket, ru: boolean): string {
  const kind = marketClass(market);
  return ({
    crypto: ru ? "Крипто" : "Crypto",
    equity: ru ? "Контракт на акцию/ETF" : "Equity/ETF-linked perp",
    index: ru ? "Контракт на индекс/корзину" : "Index/basket perp",
    commodity: ru ? "Контракт на сырьё" : "Commodity-linked perp",
    hip3: "HIP-3",
  } as const)[kind];
}
const classFilterLabel = (value: MarketClassFilter, ru: boolean) =>
  ({
    all: ru ? "Все активы" : "All assets",
    crypto: ru ? "Крипто" : "Crypto",
    equity: ru ? "Акции/ETF*" : "Stocks/ETFs*",
    index: ru ? "Индексы*" : "Indices*",
    commodity: ru ? "Сырьё*" : "Commodities*",
    hip3: "HIP-3",
  } as const)[value];

function safeStoredCoins(key: string, limit: number): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    if (!Array.isArray(value)) return [];
    return value.filter((x): x is string =>
      typeof x === "string" && x.length <= 50).slice(0, limit);
  } catch { return []; }
}

const sourceNames = {
  hlPerp: "Hyperliquid Perpetual", hlSpot: "Hyperliquid Spot", hip3: "HIP-3",
  binanceSpot: "Binance Spot", binanceUsdm: "Binance USD-M",
} as const;

export function sourceStatusLabel(status: ChartCatalogSourceStatus, ru: boolean): string {
  const labels = {
    loading: ["проверяем", "checking"],
    ready: ["доступен", "available"],
    partial: ["доступен частично", "partially available"],
    restricted: ["ограничен в этой сети", "restricted on this network"],
    "rate-limited": ["лимит запросов", "rate limited"],
    timeout: ["превышено время ожидания", "timed out"],
    unavailable: ["недоступен", "unavailable"],
    disabled: ["отключён", "disabled"],
  };
  return labels[status][ru ? 0 : 1]!;
}

export function VetoMarketPicker({
  ru, coin, markets, status, perpOk, spotOk, binanceSpotOk, binanceUsdmOk, sources,
  onSelect, onRetry,
}: {
  ru: boolean;
  coin: string;
  markets: readonly VetoMarket[];
  status: "loading" | "ready" | "degraded";
  perpOk: boolean;
  spotOk: boolean;
  binanceSpotOk?: boolean;
  binanceUsdmOk?: boolean;
  sources?: ChartMarketCatalog["sources"];
  onSelect: (coin: string) => void;
  onRetry?: () => void;
}) {
  const root = useRef<HTMLDetailsElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const summaryRef = useRef<HTMLElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<"all" | "perp" | "spot">("all");
  const [assetFilter, setAssetFilter] = useState<MarketClassFilter>("all");
  const [venueFilter, setVenueFilter] = useState<"all" | "Hyperliquid" | "Binance">("all");
  const [favorites, setFavorites] = useState<string[]>(() => safeStoredCoins(FAV_KEY, MAX_FAVORITES));
  const [recent, setRecent] = useState<string[]>(() => safeStoredCoins(RECENT_KEY, MAX_RECENT));
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const available = markets.length ? markets : FALLBACK_MARKETS;
  const verified = (marketCoin: string) => resolveVerifiedSelectedMarket(
    marketCoin, markets, perpOk, spotOk, binanceSpotOk, binanceUsdmOk,
  );
  const current = verified(coin);
  const showBinance = sources
    ? sources.binanceSpot !== "disabled" || sources.binanceUsdm !== "disabled"
    : available.some(m => m.venue === "Binance");
  const sourceEntries = (Object.keys(sourceNames) as Array<keyof typeof sourceNames>)
    .flatMap(source => {
      const state = sources?.[source];
      return state && state !== "disabled" ? [{ source, state }] : [];
    });
  const relevantSources = sourceEntries.filter(({ source }) => {
    if (venueFilter === "Binance" && !source.startsWith("binance")) return false;
    if (venueFilter === "Hyperliquid" && source.startsWith("binance")) return false;
    if (assetFilter !== "all" && assetFilter !== "crypto" && source !== "hip3") return false;
    if (assetFilter === "crypto" && source === "hip3") return false;
    if (kind === "spot") return source === "hlSpot" || source === "binanceSpot";
    if (kind === "perp") return source !== "hlSpot" && source !== "binanceSpot";
    return true;
  });
  const sourceWarnings = relevantSources.filter(({ state }) => state !== "ready" && state !== "loading");
  const nativePerpOk = sources ? sources.hlPerp === "ready" : perpOk;
  const sourcesLoading = status === "loading" &&
    (!sources || relevantSources.some(({ state }) => state === "loading"));
  const display = current?.base ?? coin;
  const quote = current?.quote ?? null;
  const marketKind = current?.kind ?? null;
  const identity = current
    ? current.venue === "Binance"
      ? `BINANCE · ${marketKind === "spot" ? "SPOT" : "USDT-M PERPETUAL"}`
      : current.dex
        ? `HIP-3 ${current.dex.toUpperCase()} · PERPETUAL`
        : `HYPERLIQUID · ${marketKind === "spot" ? "SPOT" : "PERPETUAL"}`
    : status === "loading"
      ? (ru ? "ПРОВЕРКА ИНСТРУМЕНТА…" : "VERIFYING MARKET…")
      : (ru ? "ИНСТРУМЕНТ НЕ ПОДТВЕРЖДЁН" : "MARKET UNVERIFIED");

  const { results, total } = useMemo(() => {
    const byClass = assetFilter === "all" ? available
      : available.filter(m => assetFilter === "hip3" ? !!m.dex : marketClass(m) === assetFilter);
    const byVenue = venueFilter === "all" ? byClass
      : byClass.filter(m => m.venue === venueFilter);
    const source = onlyFavorites ? byVenue.filter(m => favorites.includes(m.coin)) : byVenue;
    return selectMarketPickerResults(source, query, kind, favorites, recent, 100);
  }, [available, query, kind, assetFilter, venueFilter, favorites, recent, onlyFavorites]);

  useEffect(() => {
    const onOutside = (event: PointerEvent) => {
      if (root.current?.open && !root.current.contains(event.target as Node))
        root.current.open = false;
    };
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && root.current?.open) {
        event.preventDefault();
        root.current.open = false;
        summaryRef.current?.focus({ preventScroll: true });
        event.stopPropagation();
      }
    };
    document.addEventListener("pointerdown", onOutside);
    document.addEventListener("keydown", onEscape);
    return () => {
      document.removeEventListener("pointerdown", onOutside);
      document.removeEventListener("keydown", onEscape);
    };
  }, []);

  const persist = (key: string, values: string[]) => {
    try { localStorage.setItem(key, JSON.stringify(values)); }
    catch { /* Favorites are an optional visual preference. */ }
  };
  const toggleFavorite = (marketCoin: string) => {
    setFavorites(previous => {
      const values = previous.includes(marketCoin)
        ? previous.filter(value => value !== marketCoin)
        : [marketCoin, ...previous].slice(0, MAX_FAVORITES);
      persist(FAV_KEY, values);
      return values;
    });
  };
  const choose = (marketCoin: string) => {
    if (!verified(marketCoin)) return;
    setRecent(previous => {
      const values = [marketCoin, ...previous.filter(x => x !== marketCoin)].slice(0, MAX_RECENT);
      persist(RECENT_KEY, values);
      return values;
    });
    root.current?.removeAttribute("open");
    setQuery("");
    onSelect(marketCoin);
    summaryRef.current?.focus({ preventScroll: true });
  };
  return (
    <details className="v43-market-picker" ref={root} data-v43-market-picker
      onToggle={event => {
        if (event.currentTarget.open) {
          window.requestAnimationFrame(() => searchRef.current?.focus());
        }
      }}>
      <summary ref={summaryRef} aria-label={ru ? "Выбрать инструмент и рынок" : "Select instrument and market"}
        data-market-verified={current ? "true" : "false"}>
        <span className={"v43-market-symbol" + (marketKind === "spot" ? " is-spot" : "")}
          aria-hidden="true">{current?.dex
            ? <span className="v151-hip3-mark">{display.slice(0, 2).toUpperCase()}</span>
            : <VetoCryptoLogo ticker={display}/>}</span>
        <span className="v43-selected-label">
          <strong>{display} {quote && !current?.dex && <em>/ {quote}</em>}</strong>
          <small>{identity}</small>
        </span>
        <ChevronDown size={15} aria-hidden="true"/>
      </summary>
      <div className="v43-market-popover vcp-market-search-panel" role="group"
        aria-label={ru ? "Поиск торгового инструмента" : "Find instrument"}
        onKeyDown={event => {
          if (!["ArrowDown", "ArrowUp", "Enter"].includes(event.key)) return;
          const target = event.target;
          const rows = Array.from(resultsRef.current?.querySelectorAll<HTMLButtonElement>(
            ".v43-market-select:not(:disabled)") ?? []);
          if (target === searchRef.current) {
            if (!rows.length) return;
            event.preventDefault();
            if (event.key === "Enter") {
              // Multiple venues may share the same pair; require a deliberate choice.
              if (rows.length === 1) rows[0]?.click();
              else rows[0]?.focus();
            }
            else rows[event.key === "ArrowUp" ? rows.length - 1 : 0]?.focus();
            return;
          }
          const index = rows.indexOf(target as HTMLButtonElement);
          if (index < 0 || event.key === "Enter") return;
          event.preventDefault();
          if (event.key === "ArrowUp" && index === 0) searchRef.current?.focus();
          else rows[Math.max(0, Math.min(rows.length - 1, index + (event.key === "ArrowDown" ? 1 : -1)))]?.focus();
        }}>
        <div className="vcp-market-heading">
          <strong>{ru ? "Поиск инструментов" : "Symbol search"}</strong>
          <button type="button" aria-label={ru ? "Закрыть поиск" : "Close search"} onClick={() => {
            if (root.current) root.current.open = false;
            summaryRef.current?.focus({ preventScroll: true });
          }}><X size={18} aria-hidden="true"/></button>
        </div>
        <div className="v43-market-search">
          <Search size={16} aria-hidden="true"/>
          <input ref={searchRef} value={query} onChange={e => setQuery(e.target.value)}
            placeholder={ru ? "BTC/USDT, Bitcoin, AAPL, биржа…" : "BTC/USDT, Bitcoin, AAPL, venue…"}
            maxLength={80}
            aria-label={ru ? "Поиск по всем доступным рынкам" : "Search all available markets"}
            autoComplete="off" spellCheck={false}/>
          {query && <button type="button" aria-label={ru ? "Очистить" : "Clear"}
            onClick={() => {setQuery(""); searchRef.current?.focus();}}>
            <X size={15}/></button>}
        </div>
        <div className="v43-market-filters">
          {(["all", "perp", "spot"] as const).map(value => (
            <button type="button" key={value} aria-pressed={kind === value}
              onClick={() => {
                setKind(value);
                if (value === "spot" && assetFilter !== "all" && assetFilter !== "crypto")
                  setAssetFilter("all");
              }}>{value === "all" ? (ru ? "Все" : "All")
                : value === "perp" ? "Perpetual" : "Spot"}</button>
          ))}
          <button type="button" className="v43-favorites-only"
            aria-pressed={onlyFavorites} onClick={() => setOnlyFavorites(x => !x)}
            title={ru ? "Только избранное" : "Favorites only"}
            aria-label={ru ? "Показать только избранное" : "Show favorites only"}>
            <Star size={15} fill={onlyFavorites ? "currentColor" : "none"}/>
          </button>
        </div>
        <div className="v43-market-filters v151-market-class-filters"
          role="group" aria-label={ru ? "Класс инструмента" : "Asset category"}>
          {marketClassFilters.map(value => (
            <button type="button" key={value} aria-pressed={assetFilter === value}
              onClick={() => {
                setAssetFilter(value);
                if (value === "all" || value === "crypto") return;
                // Asset categories backed by HIP-3 cannot match Binance or Spot.
                if (venueFilter === "Binance") setVenueFilter("Hyperliquid");
                if (kind === "spot") setKind("perp");
              }}>
              {classFilterLabel(value, ru)}
            </button>
          ))}
        </div>
        {showBinance && (
          <div className="v43-market-filters v151-market-class-filters"
            role="group" aria-label={ru ? "Биржа" : "Exchange"}>
            {(["all", "Hyperliquid", "Binance"] as const).map(venue => (
              <button type="button" key={venue} aria-pressed={venueFilter === venue}
                onClick={() => {
                  setVenueFilter(venue);
                  if (venue === "Binance" && assetFilter !== "all" && assetFilter !== "crypto")
                    setAssetFilter("all");
                }}>
                {venue === "all" ? (ru ? "Все биржи" : "All venues") : venue}
              </button>
            ))}
          </div>
        )}
        <div className="v43-market-caption" role="status">
          <span>{sourcesLoading ? (ru ? "Проверяем остальные рынки…" : "Checking remaining markets…")
            : (ru ? "Доступные инструменты" : "Available instruments")}</span>
          <strong>{results.length} / {total}</strong>
        </div>
        {(sourceWarnings.length > 0 || (!sources && status === "degraded")) && <div className="v43-market-warning" role="status">
          <WifiOff size={14} aria-hidden="true"/>
          <span>{sourceWarnings.length > 0
            ? sourceWarnings.map(({ source, state }) => `${sourceNames[source]} · ${sourceStatusLabel(state, ru)}`).join(" / ")
            : (ru ? "Не удалось загрузить каталог" : "Unable to load market listings")}</span>
          {onRetry && <button type="button" className="v50-catalog-retry"
            onClick={onRetry} aria-label={ru ? "Повторить загрузку каталога" : "Retry market catalog"}>
            {ru ? "Повторить" : "Retry"}
          </button>}
        </div>}
        <div className="v43-market-results" role="list" data-v43-market-results ref={resultsRef}>
          {results.map(market => (
            <div role="listitem" className="v43-market-row" key={market.coin}>
              <button type="button" className="v43-market-select"
                disabled={!verified(market.coin)}
                aria-current={market.coin === coin ? "true" : undefined}
                onClick={() => choose(market.coin)}>
                <span className="v43-row-mark" aria-hidden="true">{market.dex
                  ? <span className="v151-hip3-mark">{market.base.slice(0, 2).toUpperCase()}</span>
                  : <VetoCryptoLogo ticker={market.base} compact/>}</span>
                <span className="v43-row-copy">
                  <strong>{market.base} {!market.dex && <em>/ {market.quote}</em>}</strong>
                  <small className="vcp-market-name" title={marketDisplayName(market)}>{marketDisplayName(market)}</small>
                </span>
                <span className="vcp-market-source" title={market.dex ? `${className(market, ru)} · HIP-3 ${market.dex}` : `${market.venue} · ${market.kind === "spot" ? "Spot" : "Perpetual"}`}>
                  <span>{market.dex ? `HIP-3 · ${market.dex.toUpperCase()}` : market.venue}</span>
                  <small>{market.dex ? className(market, ru) : market.kind === "spot" ? "Spot" : market.binanceMarket === "usdm" ? "USD-M PERP" : "Perpetual"}</small>
                </span>
                {market.coin === coin && <Check size={17} className="v43-selected-check" aria-label={ru ? "Выбран" : "Selected"}/>}
              </button>
              <button type="button" className="v43-favorite-toggle"
                aria-pressed={favorites.includes(market.coin)}
                aria-label={(favorites.includes(market.coin)
                  ? (ru ? "Убрать из избранного: " : "Remove favorite: ")
                  : (ru ? "В избранное: " : "Add favorite: ")) + market.base}
                onClick={() => toggleFavorite(market.coin)}>
                <Star size={16} fill={favorites.includes(market.coin) ? "currentColor" : "none"}/>
              </button>
            </div>
          ))}
          {!results.length && <p className="v43-no-market">
            {sourcesLoading
              ? (ru ? "Ждём ответ по выбранным источникам." : "Waiting for the selected sources.")
              : (ru ? "В доступных каталогах нет совпадений." : "No matches in the available catalogs.")}
            {" "}
            <button type="button" onClick={() => {
              setQuery("");
              setKind("all");
              setAssetFilter("all");
              setVenueFilter("all");
              setOnlyFavorites(false);
            }}>{ru ? "Сбросить фильтры" : "Reset filters"}</button>
          </p>}
        </div>
        {total > results.length && <p className="v43-market-limit" role="status">
          {ru ? `Показаны первые ${results.length} из ${total}. Уточните поиск, чтобы найти остальные.`
              : `Showing first ${results.length} of ${total}. Refine search to find more.`}
        </p>}
        {available.some(m => m.dex) && (assetFilter !== "all" && assetFilter !== "crypto" || results.some(m => m.dex)) && <p className="v151-hip3-disclaimer">
          {ru
            ? "* HIP-3 — бессрочные контракты, не акции/ETF в собственности. Наличие графика не означает доступность анализа VETO или Paper Bot."
            : "* HIP-3 markets are perpetual contracts, not owned shares/ETFs. Chart access does not imply VETO analysis or Paper Bot eligibility."}
        </p>}
        <div className="v43-market-footer">
          <span>{ru ? "Источники: Hyperliquid" : "Sources: Hyperliquid"}
            {showBinance ? " · Binance" : ""}
          </span>
          <span>HL PERP {nativePerpOk ? "✓" : "—"} · SPOT {spotOk ? "✓" : "—"}
            {" · HIP-3 " + available.filter(m => m.dex).length}
            {showBinance ?
              ` · BN SPOT ${binanceSpotOk ? "✓" : "—"} · USD-M ${binanceUsdmOk ? "✓" : "—"}` : ""}
          </span>
        </div>
      </div>
    </details>
  );
}
