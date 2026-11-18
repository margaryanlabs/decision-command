import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";

import { probeMainnetReadOnlyAccount } from "../src/lib/veto-charts-spot-venues.server.ts";

const accountId = "123420";
const credentials = { apiKey: "fixture-api-key", apiSecret: "fixture-api-secret", passphrase: "fixture-passphrase" };
const permissions = {
  ipRestrict: true, enableReading: true, enableFixReadOnly: true, enableFixApiTrade: false,
  enableWithdrawals: false, enableInternalTransfer: false, permitsUniversalTransfer: false,
  enableMargin: false, enableFutures: false, enableVanillaOptions: false,
  enableSpotAndMarginTrading: false, enablePortfolioMarginTrading: false,
};

function fixture(address, init) {
  const url = new URL(address);
  assert.equal(url.protocol, "https:");
  assert.equal(init.method, "GET");
  assert.equal(init.redirect, "error");
  assert.equal(init.body, undefined);
  assert.ok(!Object.keys(init.headers).some(h => h.toLowerCase() === "x-simulated-trading"));
  const data = {
    "/sapi/v1/account/apiRestrictions": permissions,
    "/api/v3/account": {
      uid: Number(accountId), canTrade: true, accountType: "SPOT",
      balances: [{ asset: "BTC", free: "14.2500", locked: "0" }],
    },
    "/v5/user/query-api": {
      retCode: 0,
      result: { userID: Number(accountId), readOnly: 1, permissions: { Wallet: [], Spot: ["SpotTrade"] }, ips: ["192.0.2.5"] },
    },
    "/v5/account/wallet-balance": {
      retCode: 0,
      result: { list: [{ accountType: "UNIFIED", coin: [{ coin: "BTC", walletBalance: "14.2500" }] }] },
    },
    "/api/v5/account/config": {
      code: "0",
      data: [{ uid: accountId, acctLv: "2", perm: "read_only", ip: "192.0.2.7" }],
    },
    "/api/v5/account/balance": {
      code: "0",
      data: [{ details: [{ ccy: "BTC", cashBal: "14.2500" }] }],
    },
  };
  assert.ok(Object.hasOwn(data, url.pathname));
  if (url.hostname === "api.binance.com") {
    assert.equal(init.headers["X-MBX-APIKEY"], credentials.apiKey);
    assert.match(url.searchParams.get("signature"), /^[0-9a-f]{64}$/);
  } else if (url.hostname === "api.bybit.com") {
    assert.equal(init.headers["X-BAPI-API-KEY"], credentials.apiKey);
    assert.match(init.headers["X-BAPI-SIGN"], /^[0-9a-f]{64}$/);
  } else {
    assert.equal(url.hostname, "openapi.okx.com");
    assert.equal(init.headers["OK-ACCESS-PASSPHRASE"], credentials.passphrase);
    assert.match(init.headers["OK-ACCESS-SIGN"], /^[A-Za-z0-9+/]{43}=$/);
  }
  return Response.json(data[url.pathname]);
}

test("signed account reads are Mainnet GETs and receipts redact the account and amounts", async () => {
  for (const [venue, accountMode] of [["binance", "SPOT"], ["bybit", "UNIFIED"], ["okx", "2"]]) {
    const calls = [];
    const receipt = await probeMainnetReadOnlyAccount(venue, credentials, accountId, (url, init) => {
      calls.push(new URL(url).pathname);
      return fixture(url, init);
    });
    assert.equal(calls.length, 2);
    assert.deepEqual(receipt, { ok: true, venue, mode: "mainnet", accountMode, observedCurrencyCount: 1 });
    for (const detail of [accountId, "14.2500", credentials.apiKey, credentials.apiSecret, credentials.passphrase]) {
      assert.ok(!JSON.stringify(receipt).includes(detail));
    }
  }
});

test("fails closed when keys can trade or transfer, or the provider omits scope evidence", async () => {
  const rejected = [
    ["binance", { ...permissions, enableFixApiTrade: true }],
    ["binance", { ...permissions, enableNewTransfer: true }],
    ["binance", { ...permissions, enableWithdrawals: undefined }],
    ["bybit", { retCode: 0, result: { userID: accountId, readOnly: 0, permissions: { Wallet: [] }, ips: ["192.0.2.5"] } }],
    ["bybit", { retCode: 0, result: { userID: accountId, readOnly: 1, permissions: { Wallet: ["Withdraw"] }, ips: ["192.0.2.5"] } }],
    ["okx", { code: "0", data: [{ uid: accountId, perm: "read_only,trade", ip: "192.0.2.7" }] }],
    ["okx", { code: "0", data: [{ uid: accountId, perm: "read_only", ip: "" }] }],
    ["okx", { code: "0", data: [{ uid: accountId, perm: "read_only", ip: "0.0.0.0/0" }] }],
    ["bybit", { retCode: 0, result: { userID: accountId, readOnly: 1, permissions: { Wallet: [] }, ips: ["192.0.2.1/0"] } }],
  ];
  for (const [venue, payload] of rejected) {
    let requests = 0;
    const receipt = await probeMainnetReadOnlyAccount(venue, credentials, accountId, () => {
      requests++;
      return Response.json(payload);
    });
    assert.equal(requests, 1);
    assert.deepEqual(receipt, { ok: false, venue, code: "READ_ONLY_PERMISSION_REQUIRED" });
  }
});

test("an account UID mismatch never emits evidence, even for a working key", async () => {
  for (const venue of ["binance", "bybit", "okx"]) {
    const receipt = await probeMainnetReadOnlyAccount(venue, credentials, "999999", fixture);
    assert.deepEqual(receipt, { ok: false, venue, code: "ACCOUNT_ID_MISMATCH" });
  }
  const receipt = await probeMainnetReadOnlyAccount("binance", credentials, "9007199254740992",
    (url, init) => new URL(url).pathname === "/api/v3/account"
      ? Response.json({ uid: 9007199254740992, accountType: "SPOT", balances: [] })
      : fixture(url, init));
  assert.equal(receipt.code, "ACCOUNT_ID_MISMATCH");
});

test("requires a genuine balance array and typed fields, and accepts an observed empty array", async () => {
  for (const balances of [null, [{ asset: "BTC", free: NaN, locked: "0" }],
    [{ asset: "BTC", free: "-1", locked: "0" }],
    [{ asset: "BTC", free: "5", locked: "0" }, { asset: "BTC", free: "6", locked: "0" }]]) {
    const receipt = await probeMainnetReadOnlyAccount("binance", credentials, accountId,
      (url, init) => new URL(url).pathname === "/api/v3/account"
        ? Response.json({ uid: accountId, accountType: "SPOT", balances })
        : fixture(url, init));
    assert.equal(receipt.code, "BALANCE_UNVERIFIED");
  }
  const empty = await probeMainnetReadOnlyAccount("binance", credentials, accountId,
    (url, init) => new URL(url).pathname === "/api/v3/account"
      ? Response.json({ uid: accountId, accountType: "SPOT", balances: [] })
      : fixture(url, init));
  assert.equal(empty.ok, true);
  assert.equal(empty.observedCurrencyCount, 0);
});

test("provider errors and CLI input failures never echo secret material", async () => {
  const receipt = await probeMainnetReadOnlyAccount("binance", credentials, accountId, () => {
    throw new Error(credentials.apiSecret);
  });
  assert.deepEqual(receipt, { ok: false, venue: "binance", code: "EXCHANGE_ACCOUNT_UNAVAILABLE" });
  const cli = new URL("../scripts/veto-charts-mainnet-account-probe.mjs", import.meta.url);
  const run = spawnSync(process.execPath, [cli.pathname, "okx"], {
    input: JSON.stringify({ apiSecret: credentials.apiSecret, expectedAccountId: 123 }),
    encoding: "utf8",
  });
  assert.equal(run.status, 2);
  assert.deepEqual(JSON.parse(run.stdout), { ok: false, code: "INVALID_INPUT" });
  assert.ok(!run.stderr.includes(credentials.apiSecret));
});
