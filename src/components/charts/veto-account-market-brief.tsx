import { useEffect, useState } from "react";
import { VetoAccountAssetContext } from "./veto-account-asset-context";
import { ArrowUpRight } from "lucide-react";
import { accountHref } from "@/domain/veto-charts-account-route";
import { eyeMarketObservationLabel, eyeMarketObservationState, eyePrice, eyeUsdCompact } from "@/domain/eye-lite-market";
import { chartLinkForMarketContext } from "@/domain/veto-charts-v74-market-links";
import { useEyeLiteMarketReport } from "./veto-eye-market-lens";
import { VetoTodayObservation } from "./veto-today-observation";

export function VetoAccountMarketBrief({ symbols, ru, owner }: { symbols: readonly string[]; ru: boolean; owner?: string | null }) {
  // Only the existing public market snapshot is requested. Saved symbols are
  // matched in this component and are never sent to the market endpoint.
  const [selectedSymbol, setSelectedSymbol] = useState<string | null>(null);
  const { report, state, reload } = useEyeLiteMarketReport();
  const [now,setNow]=useState(()=>Date.now());
  useEffect(()=>{const ticker=window.setInterval(()=>setNow(Date.now()),15000);return()=>window.clearInterval(ticker);},[]);
  const observation = eyeMarketObservationState(report, state, now);
  const marketsBySymbol = new Map(report.markets.map(market => [market.symbol, market]));
  const uniqueSymbols = [...new Set(symbols)];
  const matched = uniqueSymbols.flatMap(symbol => {
    const market = marketsBySymbol.get(symbol);
    const href = market && chartLinkForMarketContext(symbol, "1h", "changes");
    return market && href ? [{ market, href }] : [];
  });
  const selected = matched.slice(0, 5);
  const selectedMarket = selected.find(({ market }) => market.symbol === selectedSymbol)?.market;
  const time = report.observedAt > 0 ? new Date(report.observedAt) : null;
  const timeFormat = new Intl.DateTimeFormat(ru ? "ru-RU" : "en-GB", {
    month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC",
  });

  return <div className="ve-market-brief-body">
    <p role="status">
      {eyeMarketObservationLabel(observation, ru)}
      {time && <> · <time dateTime={time.toISOString()}>{timeFormat.format(time)} UTC</time></>}
    </p>
    <p data-today-market-coverage>{ru?"В снимке":"In snapshot"}: {matched.length}/{uniqueSymbols.length} · {ru?"Показано":"Shown"}: {selected.length}{matched.length<uniqueSymbols.length&&(ru?" · по остальным рынкам данных нет":" · no observations for the remaining markets")}</p>
    {selected.length > 0
      ? <ul className="ve-changes-list" aria-label={ru ? "Сохранённые рынки Hyperliquid" : "Saved Hyperliquid markets"}>
          {selected.map(({ market, href }) => <li key={market.symbol}>
            <a href={href}>
              <span>
                <strong>{market.symbol}</strong>
                <span>{ru ? "Сравнить закрытия 1 ч" : "Compare 1h closes"}</span>
              </span>
              <span className="ve-market-brief-price">
                <strong>{eyePrice(market.markPx, ru)} USD</strong>
                <span>{ru ? "Маркировочная цена" : "Mark price"}</span>
                <span>{market.change24hPct > 0 ? "+" : ""}{market.change24hPct.toFixed(2)}% · 24 {ru ? "ч" : "h"}</span>
              </span>
              <ArrowUpRight size={15} aria-hidden="true"/>
            </a>
          </li>)}
        </ul>
      : state === "ready" && <p>{ru
        ? "В этом снимке нет данных по сохранённым рынкам."
        : "This snapshot has no observations for your saved markets."}</p>}
    {selected.length > 0 && <>
      <label>
        {ru ? "Сравнить закрытые свечи" : "Compare closed candles"}{" "}
        <select value={selectedMarket?.symbol ?? ""} onChange={event => setSelectedSymbol(event.target.value || null)}>
          <option value="">{ru ? "Выбрать рынок" : "Choose a market"}</option>
          {selected.map(({ market }) => <option key={market.symbol}>{market.symbol}</option>)}
        </select>
      </label>
      {selectedMarket && <div>
        <p>Hyperliquid · Perpetual · {ru ? "Фандинг" : "Funding"} {(selectedMarket.fundingRate * 100).toFixed(4)}%
          {" · "}{ru ? "Открытый интерес" : "Open interest"} {eyeUsdCompact(selectedMarket.openInterestUsd, ru)}</p>
        <VetoAccountAssetContext key={selectedMarket.symbol} symbol={selectedMarket.symbol} interval="1h" catalogVerified ru={ru}/>
      </div>}
    </>}
    {owner&&<VetoTodayObservation key={owner} owner={owner} report={report} state={state} symbols={selected.map(({market})=>market.symbol)} now={now} ru={ru}/>}
    {observation === "offline" || observation === "cached" || observation === "stale"
      ? <button className="vi-action" type="button" onClick={reload}>{ru ? "Обновить снимок" : "Refresh snapshot"}</button>
      : null}
    <a className="vi-action" href={accountHref("watchlist")}>{ru ? "Все сохранённые рынки" : "All saved markets"}</a>
  </div>;
}
