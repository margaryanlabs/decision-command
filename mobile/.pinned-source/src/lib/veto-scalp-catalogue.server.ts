import "@tanstack/react-start/server-only";
import type { VetoFlowVenue } from "../domain/veto-multivenue-flow.ts";
import {
  SCALP_CEX_SEGMENT, scalpCatalogueSymbols, scalpCexSymbols, scalpHyperliquidSymbols,
} from "../domain/veto-scalp-catalogue.ts";
import { readHelixUniverse } from "./veto-helix-market-universe.server.ts";
import { publicSpotUniverse } from "./veto-public-venue-research.server.ts";

const TTL_MS = 60_000;
const MAX_SYMBOLS = 10_000;
type Catalogue = { symbols: string[]; observedAt: string; complete: boolean };
const cache = new Map<VetoFlowVenue, { catalogue: Catalogue; expiresAt: number }>();
const pending = new Map<VetoFlowVenue, Promise<Catalogue>>();

async function loadCatalogue(venue: VetoFlowVenue): Promise<Catalogue> {
  if (venue === "kraken-spot") {
    const result = await publicSpotUniverse("kraken");
    if (!result.ok) throw Error(result.code);
    return { symbols: scalpCatalogueSymbols(result.symbols), observedAt: result.observedAt, complete: true };
  }
  if (venue === "hyperliquid") {
    const response = await fetch("https://api.hyperliquid.xyz/info", {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(8_000),
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ type: "meta" }),
    });
    if (!response.ok) throw Error(response.status === 429 ? "VENUE_RATE_LIMIT" : "SCALP_CATALOGUE_UNAVAILABLE");
    return { symbols: scalpHyperliquidSymbols(await response.json()), observedAt: new Date().toISOString(), complete: true };
  }
  const [exchange, segment] = SCALP_CEX_SEGMENT[venue];
  const source = await readHelixUniverse(exchange, segment, "", 0, MAX_SYMBOLS);
  return {
    symbols: scalpCexSymbols(venue, source.items),
    observedAt: source.observedAt,
    complete: source.complete && !source.hasMore,
  };
}

export async function readScalpCatalogue(venue: VetoFlowVenue): Promise<Catalogue> {
  const cached = cache.get(venue);
  if (cached && Date.now() < cached.expiresAt) return cached.catalogue;
  const inFlight = pending.get(venue);
  if (inFlight) return inFlight;
  const request = loadCatalogue(venue).then(result => {
    if (!result.symbols.length || result.symbols.length > MAX_SYMBOLS)
      throw Error("SCALP_CATALOGUE_UNAVAILABLE");
    cache.set(venue, { catalogue: result, expiresAt: Date.now() + TTL_MS });
    return result;
  }).finally(() => { pending.delete(venue); });
  pending.set(venue, request);
  return request;
}
