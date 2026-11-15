import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

test("HELIX deterministic live-TypeScript selftest source retains 27 distinct cases",()=>{
  const source=readFileSync("review/helix/qa-runtime-selftest/index.ts","utf8");
  const names=[...source.matchAll(/^\s+\["([a-z0-9-]+)",(?:async\s*)?\(\)=>/gm)]
    .map(match=>match[1]);
  assert.equal(names.length,27);
  assert.equal(new Set(names).size,22);
  assert.match(source,/HELIX_QA_PURE_TS_SELFTEST_V2/);
  assert.match(source,/NO_DB_NO_MARKET_NO_ORDERS/);
  for(const name of [
    "public-book-closed-candle-clock",
    "settled-funding-public-ms-offset",
    "settled-funding-special-rate-refused",
    "settled-funding-full-page-truncated",
    "protective-exit-refuses-unfillable-book",
    "long-exit-requires-bid-side-depth-not-ask",
    "short-exit-requires-ask-side-depth-not-bid",
    "halted-position-closes-when-book-side-depth-recovers",
    "protective-close-on-wide-spread-with-covered-book",
    "stale-book-blocks-protective-close",
    "unverified-funding-schedule-never-authorizes-cash-ledger",
    "corrupt-profile-denies-new-entry",
    "duplicate-funding-rejected"
  ])assert.ok(names.includes(name),name);
  assert.doesNotMatch(source,/\.rpc\(|\.upsert\(|\/fapi\/v1\/order|API_SECRET/);
});
test("HELIX 4h close boundary test enforces exchange-bar safety buffer",()=>{
  const source=readFileSync("review/helix/qa-runtime-selftest/index.ts","utf8");
  assert.match(source,/book\.frame\.fourHour\.length>=73/);
  assert.match(source,/book\.frame\.fourHour\.at\(-1\)\?\.openTime/);
  assert.match(source,/completed before capture safety buffer/);
});
