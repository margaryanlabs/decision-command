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

function safeStoredCoins(key: string, limit: number): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    if (!Array.isArray(value)) return [];
    return value.filter((x): x is string =>
      typeof x === "string" && x.length <= 50).slice(0, limit);
  } catch { return []; }
}

export function VetoMarketPicker({
  ru, coin, markets, status, perpOk, spotOk, onSelect, onRetry,
}: {
  ru: boolean;
  coin: string;
  markets: readonly VetoMarket[];
  status: "loading" | "ready" | "degraded";
  perpOk: boolean;
  spotOk: boolean;
  onSelect: (coin: string) => void;
  onRetry?: () => void;
}) {
  const root = useRef<HTMLDetailsElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<"all" | "perp" | "spot">("all");
  const [favorites, setFavorites] = useState<string[]>(() => safeStoredCoins(FAV_KEY, MAX_FAVORITES));
  const [recent, setRecent] = useState<string[]>(() => safeStoredCoins(RECENT_KEY, MAX_RECENT));
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const available = markets.length ? markets : FALLBACK_MARKETS;
  const current = resolveVerifiedSelectedMarket(coin, markets, perpOk, spotOk);
  const display = current?.base ?? coin;
  const quote = current?.quote ?? null;
  const marketKind = current?.kind ?? null;
  const identity = current
    ? `HYPERLIQUID · ${marketKind === "spot" ? "SPOT" : "PERPETUAL"}`
    : status === "loading"
      ? (ru ? "ПРОВЕРКА ИНСТРУМЕНТА…" : "VERIFYING MARKET…")
      : (ru ? "ИНСТРУМЕНТ НЕ ПОДТВЕРЖДЁН" : "MARKET UNVERIFIED");

  const { results, total } = useMemo(() => {
    const source = onlyFavorites ? available.filter(m => favorites.includes(m.coin)) : available;
    return selectMarketPickerResults(source, query, kind, favorites, recent, 100);
  }, [available, query, kind, favorites, recent, onlyFavorites]);

  useEffect(() => {
    const onOutside = (event: PointerEvent) => {
      if (root.current?.open && !root.current.contains(event.target as Node))
        root.current.open = false;
    };
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && root.current?.open) {
        root.current.open = false;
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
    if (!available.some(m => m.coin === marketCoin)) return;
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
      <summary aria-label={ru ? "Выбрать криптовалюту и рынок" : "Select cryptocurrency and market"}
        data-market-verified={current ? "true" : "false"}>
        <span className={"v43-market-symbol" + (marketKind === "spot" ? " is-spot" : "")}
          aria-hidden="true"><VetoCryptoLogo ticker={display}/></span>
        <span className="v43-selected-label">
          <strong>{display} {quote && <em>/ {quote}</em>}</strong>
          <small>{identity}</small>
        </span>
        <ChevronDown size={15} aria-hidden="true"/>
      </summary>
      <div className="v43-market-popover" role="group"
        aria-label={ru ? "Поиск криптовалюты" : "Find cryptocurrency"}>
        <div className="v43-market-search">
          <Search size={16} aria-hidden="true"/>
          <input ref={searchRef} value={query} onChange={e => setQuery(e.target.value)}
            placeholder={ru ? "Монета, тикер, пара…" : "Token, ticker, market…"}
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
        <div className="v43-market-caption" role="status">
          <span>{status === "loading" ? (ru ? "Загрузка биржевого каталога…" : "Loading exchange markets…")
            : status === "degraded" ? (ru ? "Каталог частично недоступен" : "Some market listings unavailable")
            : (ru ? "Доступные рынки биржи" : "Exchange-listed markets")}</span>
          <strong>{results.length} / {total}</strong>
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
              <button type="button" className="v43-market-select" aria-current={market.coin === coin ? "true" : undefined}
                onClick={() => choose(market.coin)}>
                <span className="v43-row-mark" aria-hidden="true"><VetoCryptoLogo ticker={market.base} compact/></span>
                <span className="v43-row-copy"><strong>{market.base} <em>/ {market.quote}</em></strong>
                  <small>{market.kind === "spot" ? "SPOT" : "PERP"} · {market.venue}</small>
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
            {ru ? "Нет доступного инструмента по запросу." : "No available market matches your search."}
          </p>}
        </div>
        {total > results.length && <p className="v43-market-limit" role="status">
          {ru ? `Показаны первые ${results.length} из ${total}. Уточните поиск, чтобы найти остальные.`
              : `Showing first ${results.length} of ${total}. Refine search to find more.`}
        </p>}
        <div className="v43-market-footer">
          <span>{ru ? "Источник: Hyperliquid" : "Source: Hyperliquid"}</span>
          <span>PERP {perpOk ? "✓" : "—"} · SPOT {spotOk ? "✓" : "—"}</span>
        </div>
      </div>
    </details>
  );
}
