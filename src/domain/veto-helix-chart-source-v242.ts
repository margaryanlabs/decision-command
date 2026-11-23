/**
 * HELIX market-terminal source contract.
 * A research catalog listing and an approved trading connection are different
 * facts. This module only selects exchange-bound candle observations.
 */
import {parseBinanceInstrumentId} from "../data/market/binance-markets.ts";
import {isChartMarketCoin,type VetoMarket} from "./veto-market-catalog.ts";

export type HelixChartVenue="all"|"Hyperliquid"|"Binance";
export type HelixChartKind="all"|"spot"|"perp";
export type HelixChartClass="all"|"crypto"|"equity"|"index"|"commodity"|"hip3";
export type HelixChartFilter={
  venue:HelixChartVenue;
  kind:HelixChartKind;
  assetClass?:HelixChartClass;
  query:string;
};

/** Exact provider label only if a validated venue-specific instrument exists. */
export function helixChartSource(market:VetoMarket):string|null {
  if(market.venue==="Hyperliquid" &&
     (market.kind==="spot"||market.kind==="perp") &&
     isChartMarketCoin(market.coin) &&
     !market.coin.startsWith("BINANCE:") &&
     (market.binanceMarket==null && market.binanceSymbol==null)) {
    // HIP-3 assets must remain tied to their reported DEX namespace.
    const hasDex=typeof market.dex==="string"&&market.dex.length>0;
    const namespaceOk=hasDex
      ? market.coin.startsWith(market.dex+":") &&
        market.coin.indexOf(":")===market.dex.length
      : !market.coin.includes(":");
    if(namespaceOk) return "Hyperliquid / candleSnapshot";
  }
  if(market.venue==="Binance" &&
     (market.kind==="spot"||market.kind==="perp")) {
    const parsed=parseBinanceInstrumentId(market.coin);
    if(!parsed || market.binanceMarket!==parsed.kind ||
       market.binanceSymbol!==parsed.symbol ||
       (market.kind==="spot")!==(parsed.kind==="spot")) return null;
    return parsed.kind==="spot"?
      "Binance Spot /api/v3/klines":"Binance USD-M /fapi/v1/klines";
  }
  return null;
}

/** No fallback markets or inferred symbol/venue/type conversions. */
export function filterHelixChartMarkets(
  markets:readonly VetoMarket[], filter:HelixChartFilter,
):VetoMarket[] {
  const q=filter.query.trim().toUpperCase().slice(0,50);
  const seen=new Set<string>();
  return markets.filter(market=>{
    if(!helixChartSource(market)||
      (filter.venue!=="all"&&market.venue!==filter.venue)||
      (filter.kind!=="all"&&market.kind!==filter.kind)||
      (filter.assetClass&&filter.assetClass!=="all"&&market.assetClass!==filter.assetClass)||
      seen.has(market.coin))return false;
    if(q && ![market.coin,market.base,market.quote,market.label,market.dex??""]
      .some(value=>value.toUpperCase().includes(q)))return false;
    seen.add(market.coin);
    return true;
  });
}
