// Normalize each venue without combining sizes across contract units.
// A print time and an exchange book time are distinct from the local fetch time.
function positive(raw) {
  if (!["number", "string"].includes(typeof raw) || !Number.isFinite(+raw) || +raw <= 0)
    throw Error("invalid");
  return +raw;
}
function timestamp(raw, now, maxAge) {
  const t = positive(raw);
  if (!Number.isSafeInteger(t) || t > now + 10000 || t < now - maxAge) throw Error("stale");
  return t;
}
function ladder(rows, sign) {
  if (!Array.isArray(rows) || !rows.length) throw Error("empty");
  return rows.slice(0, 20).map(([price, size], i) => {
    const px = positive(price),
      sz = positive(size);
    if (i && sign * (px - Number(rows[i - 1][0])) <= 0) throw Error("invalid");
    return { px, sz };
  });
}
export function normalizeFlow(coin, book, tape, at) {
  const [venue, type, symbol] = coin.split(":");
  let bid, ask, stamp, events;
  if (venue === "BINANCE") {
    bid = book.bids;
    ask = book.asks;
    stamp = book.T ?? book.E;
    events = tape.map((x) => [
      x.id,
      x.time,
      x.price,
      x.qty,
      typeof x.isBuyerMaker === "boolean" ? (x.isBuyerMaker ? "sell" : "buy") : null,
    ]);
  } else if (venue === "BYBIT") {
    if (book.s !== symbol) throw Error("identity");
    bid = book.b;
    ask = book.a;
    stamp = book.ts;
    events = tape.list.map((x) => {
      if (x.symbol !== symbol) throw Error("identity");
      return [x.execId, x.time, x.price, x.size, x.side?.toLowerCase()];
    });
  } else if (venue === "OKX") {
    bid = book[0].bids;
    ask = book[0].asks;
    stamp = book[0].ts;
    events = tape.map((x) => {
      if (x.instId !== symbol) throw Error("identity");
      return [x.tradeId, x.ts, x.px, x.sz, x.side];
    });
  } else if (venue === "DERIBIT") {
    if (book.instrument_name !== symbol) throw Error("identity");
    bid = book.bids;
    ask = book.asks;
    stamp = book.timestamp;
    events = tape.trades.map((x) => {
      if (x.instrument_name !== symbol) throw Error("identity");
      return [x.trade_id, x.timestamp, x.price, x.amount, x.direction];
    });
  } else throw Error("venue");
  // The Binance Spot HTTP depth response has a sequence, but no exchange clock.
  const receivedOnly = venue === "BINANCE" && type === "SPOT" && stamp == null;
  const time = receivedOnly ? at : timestamp(stamp, at, 30000);
  const bids = ladder(bid, -1),
    asks = ladder(ask, 1);
  if (bids[0].px >= asks[0].px) throw Error("crossed");
  const ids = new Map();
  for (const [rawId, ts, price, size, side] of events) {
    if (
      !((typeof rawId === "string" && rawId.length > 0) || Number.isSafeInteger(rawId)) ||
      !["buy", "sell"].includes(side)
    )
      throw Error("invalid");
    const id = String(rawId);
    const row = {
      id,
      time: timestamp(ts, at, 86400000),
      px: positive(price),
      sz: positive(size),
      side: side === "buy" ? "B" : "A",
    };
    if (ids.has(id) && JSON.stringify(row) !== JSON.stringify(ids.get(id))) throw Error("conflict");
    ids.set(id, row);
  }
  const prints = [...ids.values()].sort((a, b) => b.time - a.time);
  return {
    coin,
    venue,
    time,
    receivedOnly,
    bids,
    asks,
    prints: prints.filter((x) => at - x.time <= 60000),
  };
}
