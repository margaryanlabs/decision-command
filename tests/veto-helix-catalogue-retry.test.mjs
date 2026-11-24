import test from "node:test";
import assert from "node:assert/strict";
import {catalogueRetryUntil} from "../src/domain/veto-helix-catalogue-retry.ts";
const now=Date.parse("2026-11-24T14:38:26Z");
test("retains the exchange's full retry window",()=>{
  assert.equal(catalogueRetryUntil(429,"2914",now),now+2914000);
  assert.equal(catalogueRetryUntil(429,"258000",now),now+258000000);
});
test("ordinary errors and invalid headers do not invent a cooldown",()=>{
  for(const header of [null,"0","-1","1.5","9999999","soon",""])assert.equal(catalogueRetryUntil(429,header,now),null);
  for(const status of [200,418,503])assert.equal(catalogueRetryUntil(status,"60",now),null);
  assert.equal(catalogueRetryUntil(429,"60",NaN),null);
});
