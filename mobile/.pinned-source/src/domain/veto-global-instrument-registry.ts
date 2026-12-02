import type { AssetDefinition } from "./asset-catalog";

type ListedKind = "equity" | "depositary_receipt" | "etf" | "exchange_traded_product";
type ListingMic = "XNAS" | "XNYS" | "ARCX";
type ProviderMic = "XNGS" | "XNMS" | "XNYS" | "ARCX";

interface ListedInstrument {
  kind: ListedKind;
  mic: ListingMic;
  issuerCountry: string;
  sector: string;
  underlying?: string;
}

export type ResearchInstrumentKind = ListedKind | "fx_pair" | "cash_index" | "spot_reference" | "commodity_reference" | "crypto_spot";

export interface ResearchInstrument {
  id: string;
  symbol: string;
  kind: ResearchInstrumentKind;
  venue: string;
  currency: string | null;
  timezone: string | null;
  baseCurrency: string | null;
  mic: ListingMic | null;
  issuerCountry: string | null;
  sector: string | null;
  underlying: string | null;
  twelveSymbol: string | null;
  twelveMic: ProviderMic | null;
}

const NASDAQ = { venue: "Nasdaq", timezone: "America/New_York" };
const NYSE = { venue: "NYSE", timezone: "America/New_York" };
const LISTINGS: Record<ListingMic, { venue: string; timezone: string }> = {
  XNAS: NASDAQ,
  XNYS: NYSE,
  ARCX: { venue: "NYSE Arca", timezone: "America/New_York" },
};
const listed = (
  mic: ListingMic, kind: ListedKind, sector: string, issuerCountry = "US", underlying?: string,
): ListedInstrument => ({
  mic, kind, sector, issuerCountry, ...(underlying ? { underlying } : {}),
});

// Explicit listing mappings. Unknown catalogue entries remain discoverable without provider routing.
const US_LISTINGS = new Map<string, ListedInstrument>([
  ["AAPL", listed("XNAS", "equity", "Technology")],
  ["NVDA", listed("XNAS", "equity", "Semiconductors")],
  ["MSFT", listed("XNAS", "equity", "Technology")],
  ["AMZN", listed("XNAS", "equity", "Consumer discretionary")],
  ["META", listed("XNAS", "equity", "Communication services")],
  ["GOOGL", listed("XNAS", "equity", "Communication services")],
  ["AMD", listed("XNAS", "equity", "Semiconductors")],
  ["TSLA", listed("XNAS", "equity", "Consumer discretionary")],
  ["PLTR", listed("XNAS", "equity", "Software")],
  ["NFLX", listed("XNAS", "equity", "Communication services")],
  ["COST", listed("XNAS", "equity", "Consumer staples")],
  ["TSM", listed("XNYS", "depositary_receipt", "Semiconductors", "TW")],
  ["JPM", listed("XNYS", "equity", "Financials")],
  ["BAC", listed("XNYS", "equity", "Financials")],
  ["V", listed("XNYS", "equity", "Financials")],
  ["MA", listed("XNYS", "equity", "Financials")],
  ["KO", listed("XNYS", "equity", "Consumer staples")],
  ["XOM", listed("XNYS", "equity", "Energy")],
  ["UNH", listed("XNYS", "equity", "Health care")],
  ["SPY", listed("ARCX", "etf", "Equities", "US", "SPX S&P 500")],
  ["QQQ", listed("XNAS", "etf", "Equities", "US", "NDX Nasdaq 100")],
  ["DIA", listed("ARCX", "etf", "Equities", "US", "DJI Dow Jones Industrial Average")],
  ["IWM", listed("ARCX", "etf", "Equities", "US", "RUT Russell 2000")],
  ["TLT", listed("XNAS", "etf", "Fixed income", "US", "US Treasury bonds")],
  ["GLD", listed("ARCX", "exchange_traded_product", "Metals", "US", "XAU Gold")],
  ["SLV", listed("ARCX", "exchange_traded_product", "Metals", "US", "XAG Silver")],
  ["USO", listed("ARCX", "exchange_traded_product", "Energy", "US", "WTI oil futures")],
]);

const TWELVE_LISTING_MICS: Record<ListingMic, ProviderMic> = {
  XNAS: "XNGS",
  XNYS: "XNYS",
  ARCX: "ARCX",
};

const unlisted = {
  currency: null, timezone: null, baseCurrency: null, mic: null,
  issuerCountry: null, sector: null, underlying: null, twelveSymbol: null, twelveMic: null,
};

export function researchInstrument(asset: AssetDefinition): ResearchInstrument | null {
  const { symbol, assetClass } = asset;
  const listing = assetClass === "stocks" ? US_LISTINGS.get(symbol) : undefined;
  if (listing) {
    const { mic, kind, issuerCountry, sector, underlying } = listing;
    return {
      ...unlisted, ...LISTINGS[mic], id: `${kind}:${mic}:${symbol}`, symbol,
      kind, mic, currency: "USD", issuerCountry, sector, underlying: underlying ?? null,
      twelveSymbol: symbol,
      twelveMic: mic === "XNAS" && kind === "etf" ? "XNMS" : TWELVE_LISTING_MICS[mic],
    };
  }
  if (assetClass === "fx" && /^[A-Z]{6}$/.test(symbol)) {
    const baseCurrency = symbol.slice(0, 3);
    const currency = symbol.slice(3);
    return {
      ...unlisted, id: `fx:otc:${baseCurrency}-${currency}`, symbol, kind: "fx_pair",
      venue: "OTC", currency, baseCurrency, twelveSymbol: `${baseCurrency}/${currency}`,
    };
  }
  if (assetClass === "indices") {
    return { ...unlisted, id: `index:cash:${symbol}`, symbol, kind: "cash_index", venue: "" };
  }
  if (assetClass === "commodities") {
    const metal = symbol === "XAU" || symbol === "XAG" || symbol === "PLATINUM";
    const kind = metal ? "spot_reference" : "commodity_reference";
    return { ...unlisted, id: `${kind}:${symbol}`, symbol, kind, venue: "" };
  }
  return null;
}

const KIND_LABELS: Record<ResearchInstrumentKind, { en: string; ru: string }> = {
  equity: { en: "Equity", ru: "Акция" },
  depositary_receipt: { en: "Depositary receipt", ru: "Депозитарная расписка" },
  etf: { en: "ETF", ru: "ETF" },
  exchange_traded_product: { en: "Exchange-traded product", ru: "Биржевой продукт" },
  fx_pair: { en: "Currency pair", ru: "Валютная пара" },
  crypto_spot: { en: "Spot cryptocurrency", ru: "Криптовалюта спот" },
  cash_index: { en: "Cash index", ru: "Спотовый индекс" },
  spot_reference: { en: "Spot reference", ru: "Спотовый ориентир" },
  commodity_reference: { en: "Commodity reference", ru: "Сырьевой ориентир" },
};

export function researchInstrumentLabel(instrument: ResearchInstrument, ru = false): string {
  return [KIND_LABELS[instrument.kind][ru ? "ru" : "en"], instrument.venue, instrument.currency]
    .filter(Boolean).join(" · ");
}

const normalizeSearch = (value: string) => value.toLowerCase().normalize("NFKC").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

export function researchAssetClass(asset: AssetDefinition): AssetDefinition["assetClass"] | "etfs" {
  const kind = researchInstrument(asset)?.kind;
  return kind === "etf" || kind === "exchange_traded_product" ? "etfs" : asset.assetClass;
}

export function matchesResearchAsset(asset: AssetDefinition, query: string): boolean {
  const tokens = normalizeSearch(query).split(" ").filter(Boolean);
  if (!tokens.length) return true;
  const instrument = researchInstrument(asset);
  const haystack = normalizeSearch([
    asset.name, asset.symbol, researchAssetClass(asset), instrument?.id, instrument?.twelveSymbol,
    instrument?.mic, instrument?.twelveMic, instrument?.venue, instrument?.currency, instrument?.baseCurrency,
    instrument?.issuerCountry, instrument?.sector, instrument?.underlying,
    ...(instrument ? [KIND_LABELS[instrument.kind].en, KIND_LABELS[instrument.kind].ru] : []),
  ].join(" "));
  return tokens.every(token => haystack.includes(token));
}

// The vendor metadata identifies FX currencies by English name. Some feeds use ISO codes.
const TWELVE_CURRENCY_NAMES: Readonly<Record<string, string>> = {
  AUD: "Australian Dollar",
  CAD: "Canadian Dollar",
  CHF: "Swiss Franc",
  EUR: "Euro",
  GBP: "British Pound",
  JPY: "Japanese Yen",
  NOK: "Norwegian Krone",
  NZD: "New Zealand Dollar",
  SEK: "Swedish Krona",
  USD: "US Dollar",
};

function matchesCurrency(code: string | null, value: unknown): boolean {
  return code !== null && typeof value === "string"
    && (value === code || value === TWELVE_CURRENCY_NAMES[code]);
}

export function matchesTwelveDataInstrument(
  instrument: ResearchInstrument, interval: string, meta: Record<string, unknown>,
): boolean {
  if (!instrument.twelveSymbol || meta["symbol"] !== instrument.twelveSymbol || meta["interval"] !== interval) return false;
  const kind = typeof meta["type"] === "string" ? meta["type"].trim().toLowerCase() : "";
  if (instrument.kind === "fx_pair") {
    return kind === "physical currency"
      && matchesCurrency(instrument.baseCurrency, meta["currency_base"])
      && matchesCurrency(instrument.currency, meta["currency_quote"]);
  }
  if (!instrument.twelveMic || meta["mic_code"] !== instrument.twelveMic || meta["currency"] !== instrument.currency
    || meta["exchange_timezone"] !== instrument.timezone) return false;
  switch (instrument.kind) {
    case "equity": return kind === "common stock";
    case "depositary_receipt": return ["american depositary receipt", "american depositary share", "depositary receipt", "depositary shares", "adr"].includes(kind);
    case "etf": return kind === "etf";
    case "exchange_traded_product": return kind === "etf" || kind === "etp" || kind === "trust";
    default: return false;
  }
}
