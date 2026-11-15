/**
 * HELIX / Public Binance QA probe disabled after ONE verified source smoke.
 * Original read-only source test remains in index.ts for code review.
 * This module never fetches Binance, queries a database or places orders.
 * Deployed with verify_jwt=true, intentionally responds HTTP 410.
 */
Deno.serve(()=>new Response("HELIX_QA_SOURCE_SMOKE_DISABLED_AFTER_HTTP_451",{
  status:410,
  headers:{"cache-control":"no-store","content-type":"text/plain"}
}));
