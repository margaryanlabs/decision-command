import {
  binanceDelta, binanceDepthBook, binanceSeed, frameRecord, sourceBook, sourcePrint,
  sourceRows, sourceSequence, type BinanceDepthDelta,
} from "../../domain/scalp-venue-book.ts";
import type { VetoVenueEvent, VetoVenueFeed } from "../../domain/veto-multivenue-flow.ts";

export function binanceSpotSnapshotTopic(feed: VetoVenueFeed) {
  return feed.exchangeSymbol.toLowerCase() + "@depth20@100ms";
}

/** Spot depth has venue timestamps only after the WS sequence bridges its REST snapshot. */
export function createBinanceSpotSession(feed: VetoVenueFeed, allowStreamSnapshots = false) {
  const ticker = feed.exchangeSymbol, stream = ticker.toLowerCase(), symbol = feed.symbol;
  const depthTopic = stream + "@depth@100ms", tradeTopic = stream + "@trade";
  const snapshotTopic = binanceSpotSnapshotTopic(feed);
  const controller = new AbortController();
  let requested = false, failed = false;
  let book: ReturnType<typeof binanceDepthBook> | null = null;
  const pending: BinanceDepthDelta[] = [];
  let initialized = false;
  let publishedSequence = false;
  let lastSnapshotId = 0;
  let lastDeltaId = 0;

  function readDepth(row: Record<string, unknown>, now: number): VetoVenueEvent | null {
    if (failed) return { kind: "gap", reason: "SNAPSHOT_UNAVAILABLE" };
    const delta = binanceDelta(row, ticker, now);
    if (!delta) return { kind: "gap", reason: "SEQUENCE_GAP" };
    if (book && initialized) {
      const outcome = book.update(delta);
      if (outcome === "RESYNC") return { kind: "gap", reason: "SEQUENCE_GAP" };
      if (outcome === "IGNORED") return null;
      lastDeltaId = delta.last;
      const snapshot = book.snapshot(symbol);
      return snapshot ? { kind: "book", book: snapshot, quality: feed.quality } : { kind: "gap", reason: "INVALID_BOOK" };
    }
    if (pending.length >= 200) return { kind: "gap", reason: "SEQUENCE_GAP" };
    pending.push(delta);
    if (!requested) {
      requested = true;
      const url = "https://data-api.binance.vision/api/v3/depth?symbol=" + ticker + "&limit=1000";
      void fetch(url, {
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(9_000)]),
        redirect: "error", cache: "no-store",
      }).then(async response => {
        if (!response.ok) throw new Error("Snapshot unavailable");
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
      if (outcome === "APPLIED") {
        applied = true;
        lastDeltaId = buffered.last;
      }
    }
    if (!applied) return null;
    initialized = true;
    const snapshot = book.snapshot(symbol);
    return snapshot ? { kind: "book", book: snapshot, quality: feed.quality } : { kind: "gap", reason: "INVALID_BOOK" };
  }

  return {
    close: () => controller.abort(),
    read(payload: unknown, now: number): VetoVenueEvent | null {
      const wrapper = frameRecord(payload), row = frameRecord(wrapper?.["data"]);
      if (failed && !allowStreamSnapshots) return { kind: "gap", reason: "SNAPSHOT_UNAVAILABLE" };
      if (!wrapper || !row) return null;
      if (wrapper["stream"] === tradeTopic && row["e"] === "trade" && row["s"] === ticker) {
        const maker = row["m"];
        if (typeof maker !== "boolean") return null;
        const trade = sourcePrint(symbol, row["t"], row["T"], row["p"], row["q"], maker ? "A" : "B", now);
        return trade ? { kind: "trades", trades: [trade] } : null;
      }
      if (allowStreamSnapshots && wrapper["stream"] === snapshotTopic && (!publishedSequence || failed)) {
        const id = sourceSequence(row["lastUpdateId"]);
        const bids = sourceRows(row["bids"], 20);
        const asks = sourceRows(row["asks"], 20);
        if (id === null || id <= lastSnapshotId || !bids || !asks) return null;
        // Spot partial depth has an update ID and no exchange event timestamp.
        const snapshot = sourceBook(symbol, now, bids, asks);
        if (!snapshot) return null;
        lastSnapshotId = id;
        return { kind: "book", book: snapshot, quality: "BINANCE_SNAPSHOT_20" };
      }
      if (wrapper["stream"] !== depthTopic || failed) return null;
      const result = readDepth(row, now);
      if (result?.kind === "book") {
        if (lastDeltaId < lastSnapshotId) return null;
        lastSnapshotId = lastDeltaId;
        publishedSequence = true;
      }
      if (allowStreamSnapshots && result?.kind === "gap") {
        failed = true;
        pending.length = 0;
        controller.abort();
        // Only invalidate a previously bridged book. Independent snapshots
        // and the trade stream are unaffected by a failure to bootstrap.
        return publishedSequence ? result : null;
      }
      return result;
    },
  };
}
