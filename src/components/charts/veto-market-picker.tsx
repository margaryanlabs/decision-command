import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search, Star, WifiOff, X } from "lucide-react";
import { VetoCryptoLogo } from "./veto-crypto-logo";
import type {
  ChartCatalogSourceStatus, ChartMarketCatalog,
} from "@/data/market/market-intelligence";
import {
  FALLBACK_MARKETS, resolveVerifiedSelectedMarket, selectMarketPickerResults, marketDisplayName, type VetoMarket,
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
    equity: ru ? "Акции/ETF · perp" : "Equity/ETF · perp",
    index: ru ? "Индексы · perp" : "Index · perp",
    commodity: ru ? "Сырьё · perp" : "Commodity · perp",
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
  onSelect, onRetry, controlledOpen,onOpenChange,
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
  controlledOpen?:boolean;onOpenChange?:(open:boolean)=>void;
}) {
  const root = useRef<HTMLDetailsElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const catalogRef = useRef<HTMLDivElement>(null);
  const triggerRef=useRef<HTMLElement>(null);
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<"all" | "perp" | "spot">("all");
  const [chosenAssetFilter, setAssetFilter] = useState<MarketClassFilter|null>(null);
  // Crypto-first browsing; typed search spans all classes unless a filter was explicitly selected.
  const assetFilter=chosenAssetFilter??(controlledOpen===undefined||query.trim()?"all":"crypto");
  const [venueFilter, setVenueFilter] = useState<"all" | "Hyperliquid" | "Binance">("all");
  const [favorites, setFavorites] = useState<string[]>(() => safeStoredCoins(FAV_KEY, MAX_FAVORITES));
  const [recent, setRecent] = useState<string[]>(() => safeStoredCoins(RECENT_KEY, MAX_RECENT));
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [onlyRecent,setOnlyRecent]=useState(false);
  const effectiveClass=chosenAssetFilter??(onlyFavorites||onlyRecent?"all":assetFilter);
  const available = markets.length ? markets : FALLBACK_MARKETS;
  const catalogCounts=useMemo(()=>{
    const counts={hlPerp:0,hlSpot:0,hip3:0,binanceSpot:0,binanceUsdm:0};
    for(const market of markets){
      if(!resolveVerifiedSelectedMarket(market.coin,[market],perpOk,spotOk,binanceSpotOk,binanceUsdmOk))continue;
      const source=market.venue==="Binance"?(market.binanceMarket==="spot"?"binanceSpot":"binanceUsdm"):market.dex?"hip3":market.kind==="spot"?"hlSpot":"hlPerp";
      counts[source]++;
    }
    return {counts,total:Object.values(counts).reduce((sum,n)=>sum+n,0)};
  },[markets,perpOk,spotOk,binanceSpotOk,binanceUsdmOk]);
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
    if (effectiveClass !== "all" && effectiveClass !== "crypto" && source !== "hip3") return false;
    if (effectiveClass === "crypto" && source === "hip3") return false;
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

  const { results:matched, total } = useMemo(() => {
    const byClass = effectiveClass === "all" ? available
      : available.filter(m => effectiveClass === "hip3" ? !!m.dex : marketClass(m) === effectiveClass);
    const byVenue = venueFilter === "all" ? byClass
      : byClass.filter(m => m.venue === venueFilter);
    const source = onlyFavorites ? byVenue.filter(m => favorites.includes(m.coin)) : onlyRecent?byVenue.filter(m=>recent.includes(m.coin)):byVenue;
    return selectMarketPickerResults(source, query, kind, favorites, recent, controlledOpen===undefined?100:source.length);
  }, [available, query, kind, effectiveClass, venueFilter, favorites, recent, onlyFavorites,onlyRecent,controlledOpen===undefined]);
  const pageSize=100;
  const pageScope=JSON.stringify([query,kind,effectiveClass,venueFilter,onlyFavorites,onlyRecent]);
  const [paging,setPaging]=useState({scope:"",index:0});
  const pageCount=Math.max(1,Math.ceil(matched.length/pageSize));
  const pageIndex=paging.scope===pageScope?Math.min(paging.index,pageCount-1):0;
  const results=matched.slice(pageIndex*pageSize,(pageIndex+1)*pageSize);
  // A return to an old filter must start at page one; preserve current page on catalog refresh.
  useEffect(()=>{setPaging(old=>old.scope===pageScope?old:{scope:pageScope,index:0});},[pageScope]);
  useEffect(()=>{if(controlledOpen){catalogRef.current?.scrollTo({top:0,behavior:"auto"});catalogRef.current?.querySelector<HTMLElement>(".vcd-catalog-scroll")?.scrollTo({top:0,behavior:"auto"});}},[controlledOpen,pageScope,pageIndex]);

  const closePicker=(restore=false)=>{
    if(controlledOpen!==undefined)onOpenChange?.(false);
    else if(root.current)root.current.open=false;
    if(restore)triggerRef.current?.focus({preventScroll:true});
  };
  useEffect(() => {
    const onOutside = (event: PointerEvent) => {
      if (root.current?.open && !root.current.contains(event.target as Node))
        closePicker();
    };
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented && root.current?.open) {
        closePicker(true);
        event.preventDefault();
        event.stopPropagation();
      }
    };
    document.addEventListener("pointerdown", onOutside);
    document.addEventListener("keydown", onEscape);
    return () => {
      document.removeEventListener("pointerdown", onOutside);
      document.removeEventListener("keydown", onEscape);
    };
  }, [controlledOpen,onOpenChange]);
  useEffect(()=>{
    if(!controlledOpen)return;
    const old=document.body.style.overflow;
    document.body.style.overflow="hidden";
    const frame=requestAnimationFrame(()=>searchRef.current?.focus({preventScroll:true}));
    return()=>{cancelAnimationFrame(frame);document.body.style.overflow=old;};
  },[controlledOpen]);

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
    searchRef.current?.blur();
    closePicker();
    setQuery("");
    setAssetFilter(null);
    onSelect(marketCoin);
    triggerRef.current?.focus({preventScroll:true});
  };
  return (
    <details className="v43-market-picker" ref={root} data-v43-market-picker
      {...(controlledOpen===undefined?{}:{open:controlledOpen})}
      onToggle={event => {
        if (controlledOpen===undefined&&event.currentTarget.open) {
          window.requestAnimationFrame(() => searchRef.current?.focus());
        }
      }}>
      <summary ref={triggerRef} aria-expanded={controlledOpen} onClick={event=>{if(controlledOpen!==undefined){event.preventDefault();onOpenChange?.(!controlledOpen);}}} aria-label={ru ? "Выбрать инструмент и рынок" : "Select instrument and market"}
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
      <div ref={catalogRef} className="v43-market-popover" data-vcd-catalog-flow={controlledOpen!==undefined?"true":undefined} role={controlledOpen===undefined?"group":"dialog"}
        aria-label={ru ? "Поиск торгового инструмента" : "Find instrument"}
        onKeyDown={event=>{
          if(controlledOpen!==true||event.key!=="Tab")return;
          const nodes=Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),summary,select:not(:disabled),[tabindex="0"]')).filter(node=>node.getClientRects().length>0);
          const first=nodes[0],last=nodes.at(-1);
          if(event.shiftKey&&document.activeElement===first&&last){event.preventDefault();last.focus();}
          else if(!event.shiftKey&&document.activeElement===last&&first){event.preventDefault();first.focus();}
        }}>
        <div className="vcd-asset-search-head">
        {controlledOpen!==undefined&&<header className="vcd-asset-heading"><strong>{ru?"Инструменты":"Instruments"}</strong><button type="button" onClick={()=>closePicker(true)} aria-label={ru?"Закрыть поиск":"Close asset search"}><X size={18}/></button></header>}
        <div className="v43-market-search">
          <Search size={16} aria-hidden="true"/>
          <input ref={searchRef} value={query} onChange={e => setQuery(e.target.value)}
            onKeyDown={event=>{
              if(event.key==="ArrowDown"){const first=root.current?.querySelector<HTMLButtonElement>(".v43-market-select:not(:disabled)");if(first){event.preventDefault();first.focus();}}
              if(event.key==="Enter"){const first=results.find(m=>verified(m.coin));if(first){event.preventDefault();choose(first.coin);}}
            }}
            placeholder={ru ? "BTC, Apple / AAPL, ETHUSDT…" : "BTC, Apple / AAPL, ETHUSDT…"}
            maxLength={80}
            aria-label={ru ? "Поиск по всем доступным рынкам" : "Search all available markets"}
            autoComplete="off" spellCheck={false}/>
          {query && <button type="button" aria-label={ru ? "Очистить" : "Clear"}
            onClick={() => {setQuery(""); searchRef.current?.focus();}}>
            <X size={15}/></button>}
        </div>
        </div>
        <div className="vcd-catalog-scroll">
        {controlledOpen!==undefined&&<div className="vcd-catalog-views" role="group" aria-label={ru?"Список инструментов":"Instrument list"}>
          <button type="button" aria-pressed={!onlyFavorites&&!onlyRecent} onClick={()=>{setOnlyFavorites(false);setOnlyRecent(false);setAssetFilter(null);}}>{ru?"Рынки":"Markets"}</button>
          <button type="button" aria-pressed={onlyFavorites} onClick={()=>{setOnlyFavorites(true);setOnlyRecent(false);setAssetFilter(null);setKind("all");setVenueFilter("all");}}>{ru?"Избранное":"Favorites"} · {favorites.length}</button>
          <button type="button" aria-pressed={onlyRecent} onClick={()=>{setOnlyFavorites(false);setOnlyRecent(true);setAssetFilter(null);setKind("all");setVenueFilter("all");}}>{ru?"Недавние":"Recent"} · {recent.length}</button>
        </div>}
        {controlledOpen!==undefined?<div className="vcd-catalog-selects">
          <select aria-label={ru?"Тип рынка":"Market type"} value={kind} onChange={e=>{const value=e.currentTarget.value;if(value==="all"||value==="perp"||value==="spot"){setKind(value);if(value==="spot"&&effectiveClass!=="all"&&effectiveClass!=="crypto")setAssetFilter("all");}}}>
            <option value="all">{ru?"Все рынки":"All markets"}</option><option value="spot">Spot</option><option value="perp">Perpetual</option>
          </select>
          <select aria-label={ru?"Класс инструмента":"Asset category"} value={chosenAssetFilter??""} onChange={e=>{const value=marketClassFilters.find(v=>v===e.currentTarget.value);setAssetFilter(value??null);if(value&&value!=="all"&&value!=="crypto"){if(venueFilter==="Binance")setVenueFilter("Hyperliquid");if(kind==="spot")setKind("perp");}}}>
            <option value="">{ru?"Авто · крипто сначала":"Auto · crypto first"}</option>{marketClassFilters.map(value=><option key={value} value={value}>{classFilterLabel(value,ru)}</option>)}
          </select>
          {showBinance&&<select aria-label={ru?"Биржа":"Exchange"} value={venueFilter} onChange={e=>{const value=e.currentTarget.value;if(value==="all"||value==="Binance"||value==="Hyperliquid"){setVenueFilter(value);if(value==="Binance"&&effectiveClass!=="all"&&effectiveClass!=="crypto")setAssetFilter("all");}}}>
            <option value="all">{ru?"Все биржи":"All exchanges"}</option><option>Hyperliquid</option><option>Binance</option>
          </select>}
        </div>:<>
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
          {controlledOpen===undefined&&<button type="button" className="v43-favorites-only"
            aria-pressed={onlyFavorites} onClick={() => setOnlyFavorites(x => !x)}
            title={ru ? "Только избранное" : "Favorites only"}
            aria-label={ru ? "Показать только избранное" : "Show favorites only"}>
            <Star size={15} fill={onlyFavorites ? "currentColor" : "none"}/>
          </button>}
        </div>
        <div className="v43-market-filters v151-market-class-filters"
          role="group" aria-label={ru ? "Класс инструмента" : "Asset category"}>
          {marketClassFilters.map(value => (
            <button type="button" key={value} aria-pressed={effectiveClass === value}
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

        </>}
        <div className="v43-market-caption" role="status">
          <span>{sourcesLoading ? (ru ? "Проверяем остальные рынки…" : "Checking remaining markets…")
            : (ru ? "Совпадения по фильтрам" : "Filter matches")}</span>
          <strong>{results.length} / {total}</strong>
        </div>
        {controlledOpen!==undefined&&<details className="vcd-catalog-coverage" data-catalog-verified-total={catalogCounts.total} data-catalog-matches={total}>
          <summary>{ru?"Подтверждённый каталог":"Verified catalog"} · {catalogCounts.total} {status==="loading"?(ru?"· проверка…":"· checking…"):""}</summary>
          <dl>{(Object.keys(sourceNames) as Array<keyof typeof sourceNames>).map(source=><div key={source} data-catalog-source={source} data-source-count={catalogCounts.counts[source]}><dt>{sourceNames[source]}</dt><dd>{catalogCounts.counts[source]} · {sourceStatusLabel(sources?.[source]??(status==="loading"?"loading":"unavailable"),ru)}</dd></div>)}</dl>
          <small>{ru?"Общее число не зависит от поиска. Включены только подтверждённые инструменты текущей загрузки.":"Total is independent of search. Includes only verified instruments from the current catalog load."}</small>
        </details>}
        {(sourceWarnings.length > 0 || (!sources && status === "degraded")) && <div className="v43-market-warning" role="status">
          <WifiOff size={14} aria-hidden="true"/>
          <details className="vcd-catalog-warning-detail"><summary>{sourceWarnings.length>0?(ru?`Ограничения источников: ${sourceWarnings.length}`:`Source limitations: ${sourceWarnings.length}`):(ru?"Каталог недоступен":"Catalog unavailable")}</summary><span>{sourceWarnings.length > 0
            ? sourceWarnings.map(({ source, state }) => `${sourceNames[source]} · ${sourceStatusLabel(state, ru)}`).join(" / ")
            : (ru ? "Не удалось загрузить каталог" : "Unable to load market listings")}</span></details>
          {onRetry && <button type="button" className="v50-catalog-retry"
            onClick={onRetry} aria-label={ru ? "Повторить загрузку каталога" : "Retry market catalog"}>
            {ru ? "Повторить" : "Retry"}
          </button>}
        </div>}
        <div className="v43-market-results" role="list" data-v43-market-results
          onKeyDown={event=>{
            if(!["ArrowDown","ArrowUp","Home","End"].includes(event.key))return;
            const options=[...event.currentTarget.querySelectorAll<HTMLButtonElement>(".v43-market-select:not(:disabled)")];
            const current=options.indexOf(document.activeElement as HTMLButtonElement);
            if(current<0||!options.length)return;
            event.preventDefault();
            if(event.key==="ArrowUp"&&current===0){searchRef.current?.focus();return;}
            const index=event.key==="Home"?0:event.key==="End"?options.length-1:Math.max(0,Math.min(options.length-1,current+(event.key==="ArrowDown"?1:-1)));
            options[index]?.focus();
          }}>
          {results.map(market => (
            <div role="listitem" className="v43-market-row" key={market.coin}>
              <button type="button" className="v43-market-select"
                data-market-coin={market.coin}
                disabled={!verified(market.coin)}
                aria-current={market.coin === coin ? "true" : undefined}
                onClick={() => choose(market.coin)}>
                <span className="v43-row-mark" aria-hidden="true">{market.dex
                  ? <span className="v151-hip3-mark">{market.base.slice(0, 2).toUpperCase()}</span>
                  : <VetoCryptoLogo ticker={market.base} compact/>}</span>
                <span className="v43-row-copy">
                  <strong>{market.base} {!market.dex && <em>/ {market.quote}</em>}</strong>
                  {controlledOpen!==undefined&&<span className="vcd-market-fullname">{marketDisplayName(market)}</span>}
                  <small>{controlledOpen!==undefined&&<svg className="vcd-exchange-mark" viewBox="0 0 24 24" aria-hidden="true" focusable="false">{market.venue==="Binance"?<path fill="#F0B90B" d="m7.068 12-2.03 2.03L3.003 12l2.03-2.03zm4.935-4.935 3.482 3.483 2.03-2.03L12.003 3 6.485 8.518l2.03 2.03zm6.964 2.905L16.937 12l2.03 2.03 2.03-2.03zm-6.964 6.965L8.52 13.452l-2.03 2.03L12.003 21l5.512-5.518-2.03-2.03zm0-2.905 2.03-2.03-2.03-2.03L9.967 12z"/>:<path fill="#50D2C1" d="M21 11.937a9.4 9.4 0 0 1-.901 4.112c-.867 1.863-2.947 3.387-4.846 1.765-1.55-1.322-1.837-4.005-4.157-4.398-3.07-.361-3.145 3.092-5.15 3.482-2.236.44-2.978-3.206-2.945-4.862s.487-3.984 2.43-3.984c2.236 0 2.386 3.283 5.224 3.105 2.81-.186 2.86-3.602 4.696-5.064 1.585-1.264 3.448-.337 4.381 1.184.865 1.406 1.245 3.057 1.265 4.66z"/>}</svg>}
                    {market.dex
                    ? `${className(market, ru)} · HIP-3 ${market.dex.toUpperCase()} · ${ru?"БЕССРОЧНЫЙ":"PERPETUAL"}`
                    : `${market.kind === "spot" ? "SPOT" : "PERP"} · ${market.venue}`}</small>
                </span>
                {market.coin === coin && <Check size={17} className="v43-selected-check" aria-label={ru ? "Выбран" : "Selected"}/>}
              </button>
              <button type="button" className="v43-favorite-toggle"
                aria-pressed={favorites.includes(market.coin)}
                aria-label={(favorites.includes(market.coin)
                  ? (ru ? "Убрать из избранного: " : "Remove favorite: ")
                  : (ru ? "В избранное: " : "Add favorite: ")) + market.base + "/" + market.quote + " · " + market.venue + " · " + market.kind}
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
              setOnlyFavorites(false);setOnlyRecent(false);
            }}>{ru ? "Сбросить фильтры" : "Reset filters"}</button>
          </p>}
        </div>
        {controlledOpen!==undefined&&pageCount>1&&<nav className="vcd-catalog-pagination" aria-label={ru?"Страницы каталога":"Catalog pages"}>
          <button type="button" disabled={pageIndex===0} onClick={()=>{setPaging({scope:pageScope,index:pageIndex-1});searchRef.current?.focus({preventScroll:true});}}>{ru?"Назад":"Previous"}</button>
          <span>{pageIndex+1} / {pageCount} · {pageIndex*pageSize+1}–{Math.min((pageIndex+1)*pageSize,total)}</span>
          <button type="button" disabled={pageIndex+1>=pageCount} onClick={()=>{setPaging({scope:pageScope,index:pageIndex+1});searchRef.current?.focus({preventScroll:true});}}>{ru?"Далее":"Next"}</button>
        </nav>}
        {controlledOpen===undefined&&total > results.length && <p className="v43-market-limit" role="status">
          {ru ? `Показаны первые ${results.length} из ${total}. Уточните поиск, чтобы найти остальные.`
              : `Showing first ${results.length} of ${total}. Refine search to find more.`}
        </p>}
        {available.some(m => m.dex) && <details className="v151-hip3-disclaimer"><summary>{ru?"HIP-3 · контракты, не акции":"HIP-3 · contracts, not shares"}</summary>
          <p>{ru
            ? "HIP-3 — бессрочные контракты, не акции/ETF в собственности. Наличие графика не означает доступность анализа VETO или Paper Bot."
            : "HIP-3 markets are perpetual contracts, not owned shares/ETFs. Chart access does not imply VETO analysis or Paper Bot eligibility."}</p>
        </details>}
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
      </div>
    </details>
  );
}
