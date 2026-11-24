import {binanceSpotPublicGuard} from "../../domain/veto-binance-public-guard.ts";
import { binanceDelta, binanceDepthBook, binanceSeed, frameRecord, sourcePrint, type BinanceDepthDelta } from "../../domain/scalp-venue-book.ts";
import type { VetoVenueEvent, VetoVenueFeed } from "../../domain/veto-multivenue-flow.ts";

/** Spot depth has venue timestamps only after the WS sequence bridges its REST snapshot. */
export function createBinanceSpotSession(feed: VetoVenueFeed) {
  const ticker = feed.exchangeSymbol, stream = ticker.toLowerCase(), symbol = feed.symbol;
  const depthTopic = stream + "@depth@100ms", tradeTopic = stream + "@trade";
  const controller = new AbortController();
  let requested = false, failed = false;
  let book: ReturnType<typeof binanceDepthBook> | null = null;
  const pending: BinanceDepthDelta[] = [];
  let initialized = false;
  return {
    close: () => controller.abort(),
    read(payload: unknown, now: number): VetoVenueEvent | null {
      const wrapper = frameRecord(payload), row = frameRecord(wrapper?.["data"]);
      if (failed) return { kind: "gap", reason: "SNAPSHOT_UNAVAILABLE" };
      if (!wrapper || !row) return null;
      if (wrapper["stream"] === tradeTopic && row["e"] === "trade" && row["s"] === ticker) {
        const maker = row["m"];
        if (typeof maker !== "boolean") return null;
        const trade = sourcePrint(symbol, row["t"], row["T"], row["p"], row["q"], maker ? "A" : "B", now);
        return trade ? { kind: "trades", trades: [trade] } : null;
      }
      if (wrapper["stream"] !== depthTopic) return null;
      const delta = binanceDelta(row, ticker, now);
      if (!delta) return { kind: "gap", reason: "SEQUENCE_GAP" };
      if (book && initialized) {
        const outcome = book.update(delta);
        if (outcome === "RESYNC") return { kind: "gap", reason: "SEQUENCE_GAP" };
        if (outcome === "IGNORED") return null;
        const snapshot = book.snapshot(symbol);
        return snapshot ? { kind: "book", book: snapshot, quality: feed.quality } : { kind: "gap", reason: "INVALID_BOOK" };
      }
      if (pending.length >= 200) return { kind: "gap", reason: "SEQUENCE_GAP" };
      pending.push(delta);
      if (!requested) {
        if (binanceSpotPublicGuard.remaining()>0) return {kind:"gap",reason:"SNAPSHOT_UNAVAILABLE"};
        requested = true;
        const url = "https://data-api.binance.vision/api/v3/depth?symbol=" + ticker + "&limit=1000";
        void fetch(url, {
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(9_000)]),
          redirect: "error", cache: "no-store",
        }).then(async response => {
          if (!response.ok) {
            binanceSpotPublicGuard.observe(response.status,response.headers.get("Retry-After"));
            throw new Error("Snapshot unavailable");
          }
          const raw = await response.text();
          if (raw.length > 300_000) throw new Error("Snapshot too large");
          const seed = binanceSeed(JSON.parse(raw));
          if (!seed) throw new Error("Snapshot invalid");
          book = binanceDepthBook(seed);
        }).catch(() => { failed = true; });
      }
      if (!book) return null;
      let applied = false;
      for (const buffered of pending.splice(0)) {
        const outcome = book.update(buffered);
        if (outcome === "RESYNC") return { kind: "gap", reason: "SEQUENCE_GAP" };
        applied ||= outcome === "APPLIED";
      }
      if (!applied) return null;
      initialized = true;
      const snapshot = book.snapshot(symbol);
      return snapshot ? { kind: "book", book: snapshot, quality: feed.quality } : { kind: "gap", reason: "INVALID_BOOK" };
    },
  };
}
