import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search, Star, WifiOff, X } from "lucide-react";
import { VetoCryptoLogo } from "./veto-crypto-logo";
import {
  FALLBACK_MARKETS, resolveVerifiedSelectedMarket, selectMarketPickerResults, type VetoMarket,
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

export function VetoMarketPicker({
  ru, coin, markets, status, perpOk, spotOk, binanceSpotOk, binanceUsdmOk,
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
  onSelect: (coin: string) => void;
  onRetry?: () => void;
}) {
  const root = useRef<HTMLDetailsElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<"all" | "perp" | "spot">("all");
  const [assetFilter, setAssetFilter] = useState<MarketClassFilter>("all");
  const [venueFilter, setVenueFilter] = useState<"all" | "Hyperliquid" | "Binance">("all");
  const [favorites, setFavorites] = useState<string[]>(() => safeStoredCoins(FAV_KEY, MAX_FAVORITES));
  const [recent, setRecent] = useState<string[]>(() => safeStoredCoins(RECENT_KEY, MAX_RECENT));
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const available = markets.length ? markets : FALLBACK_MARKETS;
  const marketSources = [
    ["Hyperliquid Perp", perpOk], ["Hyperliquid Spot", spotOk],
    ["Binance Spot", binanceSpotOk], ["Binance USD-M", binanceUsdmOk],
  ] as const;
  const verified = (marketCoin: string) => resolveVerifiedSelectedMarket(
    marketCoin, markets, perpOk, spotOk, binanceSpotOk, binanceUsdmOk,
  );
  const current = verified(coin);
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
      : available.filter(m => marketClass(m) === assetFilter);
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
        root.current.open = false;
        root.current.querySelector("summary")?.focus();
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
  };
  return (
    <details className="v43-market-picker" ref={root} data-v43-market-picker
      onToggle={event => {
        if (event.currentTarget.open) {
          window.requestAnimationFrame(() => searchRef.current?.focus());
        }
      }}>
      <summary aria-label={ru ? "Выбрать инструмент и рынок" : "Select instrument and market"}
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
      <div className="v43-market-popover" role="group"
        aria-label={ru ? "Поиск торгового инструмента" : "Find instrument"}>
        <div className="v43-market-search">
          <Search size={16} aria-hidden="true"/>
          <input ref={searchRef} value={query} onChange={e => setQuery(e.target.value)}
            placeholder={ru ? "BTCUSDT, ETHBTC, NVDA…" : "BTCUSDT, ETHBTC, NVDA…"}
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
              onClick={() => setKind(value)}>{value === "all" ? (ru ? "Все" : "All")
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
              onClick={() => setAssetFilter(value)}>
              {classFilterLabel(value, ru)}
            </button>
          ))}
        </div>
        {binanceSpotOk !== undefined && (
          <div className="v43-market-filters v151-market-class-filters"
            role="group" aria-label={ru ? "Биржа" : "Exchange"}>
            {(["all", "Hyperliquid", "Binance"] as const).map(venue => (
              <button type="button" key={venue} aria-pressed={venueFilter === venue}
                onClick={() => setVenueFilter(venue)}>
                {venue === "all" ? (ru ? "Все биржи" : "All venues") : venue}
              </button>
            ))}
          </div>
        )}
        <div className="v43-market-caption" role="status">
          <span>{status === "loading" ? (ru ? "Загрузка биржевого каталога…" : "Loading exchange markets…")
            : status === "degraded" ? (ru ? "Каталог частично недоступен" : "Some market listings unavailable")
            : (ru ? "Доступные рынки биржи" : "Exchange-listed markets")}</span>
          {status !== "loading" && <strong>{results.length} / {total}</strong>}
        </div>
        {status === "degraded" && <div className="v43-market-warning">
          <WifiOff size={14} aria-hidden="true"/>
          <span>{ru ? "Каталог не подтверждён полностью. Старые рынки могут отсутствовать."
              : "Catalog not fully verified. Previous listings may be missing."}</span>
          {onRetry && <button type="button" className="v50-catalog-retry"
            onClick={onRetry} aria-label={ru ? "Повторить загрузку каталога" : "Retry market catalog"}>
            {ru ? "Повторить" : "Retry"}
          </button>}
        </div>}
        <div className="v43-market-results" role="list" data-v43-market-results>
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
                  <small>{market.dex
                    ? `${className(market, ru)} · HIP-3 ${market.dex} · PERP`
                    : `${market.kind === "spot" ? "SPOT" : "PERP"} · ${market.venue}`}</small>
                  {(market.venue === "Binance" || market.dex) && <small className="v43-market-capability">
                    {ru ? "График" : "Chart"}
                  </small>}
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
          {!results.length && <p className="v43-no-market" role="status">
            {status === "loading"
              ? (ru ? "Проверяем рынки бирж…" : "Checking exchange listings…")
              : status === "degraded"
                ? (ru ? "В доступной части каталога совпадений пока нет." : "No match in the available part of the catalog.")
                : (ru ? "Нет доступного инструмента по запросу." : "No available market matches your search.")}
          </p>}
        </div>
        {total > results.length && <p className="v43-market-limit" role="status">
          {ru ? `Показаны первые ${results.length} из ${total}. Уточните поиск, чтобы найти остальные.`
              : `Showing first ${results.length} of ${total}. Refine search to find more.`}
        </p>}
        {available.some(m => m.dex) && <p className="v151-hip3-disclaimer">
          {ru
            ? "* HIP-3 — бессрочные контракты, не акции/ETF в собственности. Наличие графика не означает доступность анализа VETO или Paper Bot."
            : "* HIP-3 markets are perpetual contracts, not owned shares/ETFs. Chart access does not imply VETO analysis or Paper Bot eligibility."}
        </p>}
        <div className="v43-market-footer">
          <ul className="v43-market-sources" aria-label={ru ? "Статус источников каталога" : "Catalog source status"}>
            {marketSources.filter(([, available]) => available !== undefined).map(([source, available]) => (
              <li key={source} data-available={available === true}>
                {source} · {available ? (ru ? "получен" : "loaded")
                  : status === "loading" ? (ru ? "проверка" : "checking")
                  : (ru ? "недоступен" : "unavailable")}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </details>
  );
}
