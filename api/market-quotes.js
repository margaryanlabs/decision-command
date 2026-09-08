const QUOTE_SYMBOLS = Object.freeze({
  NVDA: "nvda.us",
  AAPL: "aapl.us",
  MSFT: "msft.us",
  AMZN: "amzn.us",
  META: "meta.us",
  GOOGL: "googl.us",
  TSLA: "tsla.us",
  SPX: "^spx",
  NDX: "^ndx",
  DAX: "^dax",
  N225: "^nkx",
  XAU: "xauusd",
  XAG: "xagusd",
  WTI: "cl.f",
  COPPER: "hg.f",
  EURUSD: "eurusd",
  GBPUSD: "gbpusd",
  USDJPY: "usdjpy",
  DXY: "dxy",
});

const reverseSymbols = Object.fromEntries(
  Object.entries(QUOTE_SYMBOLS).map(([asset, provider]) => [provider.toUpperCase(), asset]),
);

function csvRow(line) {
  const values = [];
  let value = "";
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (char === '"') {
      if (quoted && line[index + 1] === '"') {
        value += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (char === "," && !quoted) {
      values.push(value);
      value = "";
    } else {
      value += char;
    }
  }
  values.push(value);
  return values;
}

function parseNumber(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseQuotes(text, fetchedAt) {
  const lines = text.trim().split(/\r?\n/).filter(Boolean);
  if (lines.length < 2) return [];
  const headers = csvRow(lines[0]).map((item) => item.trim());
  return lines.slice(1).flatMap((line) => {
    const values = csvRow(line);
    const row = Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ""]));
    const providerSymbol = String(row.Symbol ?? row.symbol ?? "").trim().toUpperCase();
    const asset = reverseSymbols[providerSymbol];
    const price = parseNumber(row.Close);
    if (!asset || price === null || price <= 0) return [];
    const previousClose = parseNumber(row.Prev ?? row["Prev."] ?? row.Previous);
    const changePercent =
      previousClose !== null && previousClose > 0
        ? ((price - previousClose) / previousClose) * 100
        : null;
    return [{
      symbol: asset,
      price,
      changePercent,
      previousClose,
      providerSymbol: providerSymbol.toLowerCase(),
      providerDate: String(row.Date ?? "").trim() || null,
      providerTime: String(row.Time ?? "").trim() || null,
      fetchedAt,
      source: "STOOQ_PUBLIC_QUOTE",
      authority: "MARKET_DATA_ONLY",
    }];
  });
}

export default async function handler(request, response) {
  if (request.method !== "GET") {
    response.setHeader("Allow", "GET");
    return response.status(405).json({ error: "method_not_allowed" });
  }
  const url = new URL(request.url, "http://localhost");
  const requested = (url.searchParams.get("symbols") ?? "")
    .split(",")
    .map((item) => item.trim().toUpperCase())
    .filter(Boolean);
  const assets = (requested.length ? requested : Object.keys(QUOTE_SYMBOLS)).filter(
    (symbol) => QUOTE_SYMBOLS[symbol],
  );
  const providerSymbols = assets.map((symbol) => QUOTE_SYMBOLS[symbol]);
  if (!providerSymbols.length) {
    return response.status(200).json({
      provider: "STOOQ_PUBLIC_QUOTE",
      authority: "MARKET_DATA_ONLY",
      quotes: [],
      fetchedAt: new Date().toISOString(),
    });
  }

  const params = new URLSearchParams({
    s: providerSymbols.join(" "),
    f: "sd2t2ohlcvnp",
    h: "",
    e: "csv",
  });
  const fetchedAt = new Date().toISOString();
  try {
    const upstream = await fetch(`https://stooq.com/q/l/?${params.toString()}`, {
      headers: { "User-Agent": "VETO-Decision-Command/1.0 market-data-only" },
      signal: AbortSignal.timeout(8_000),
    });
    const text = await upstream.text();
    if (!upstream.ok || /exceeded|apikey/i.test(text)) {
      throw new Error(`quote_upstream_${upstream.status}`);
    }
    const quotes = parseQuotes(text, fetchedAt);
    response.setHeader("Cache-Control", "public, s-maxage=30, stale-while-revalidate=120");
    return response.status(200).json({
      provider: "STOOQ_PUBLIC_QUOTE",
      authority: "MARKET_DATA_ONLY",
      delay: "PROVIDER_DEPENDENT",
      quotes,
      requested: assets.length,
      observed: quotes.length,
      fetchedAt,
    });
  } catch (error) {
    response.setHeader("Cache-Control", "no-store");
    return response.status(502).json({
      provider: "STOOQ_PUBLIC_QUOTE",
      authority: "MARKET_DATA_ONLY",
      quotes: [],
      fetchedAt,
      error: error instanceof Error ? error.message : "quote_upstream_failed",
    });
  }
}
