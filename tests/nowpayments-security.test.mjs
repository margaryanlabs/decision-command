import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { afterEach, test } from "node:test";

import {
  nowPaymentsConfigured,
  paymentCallbackUrl,
  verifyNowPaymentsIpn,
} from "../src/lib/nowpayments.server.ts";

const ENV_KEYS = [
  "NOWPAYMENTS_API_KEY",
  "NOWPAYMENTS_IPN_SECRET",
  "VETO_PUBLIC_ORIGIN",
  "PUBLIC_APP_ORIGIN",
];
const originalEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));

afterEach(() => {
  for (const key of ENV_KEYS) {
    const value = originalEnv[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

function configure() {
  process.env.NOWPAYMENTS_API_KEY = "test-api-key";
  process.env.NOWPAYMENTS_IPN_SECRET = "test-ipn-secret";
  process.env.VETO_PUBLIC_ORIGIN = "https://vetaintelligence.com";
}

test("NOWPayments checkout requires API key, IPN secret and trusted public origin", () => {
  configure();
  assert.equal(nowPaymentsConfigured(), true);

  delete process.env.NOWPAYMENTS_IPN_SECRET;
  assert.equal(nowPaymentsConfigured(), false);

  process.env.NOWPAYMENTS_IPN_SECRET = "test-ipn-secret";
  process.env.VETO_PUBLIC_ORIGIN = "http://attacker.example";
  assert.equal(nowPaymentsConfigured(), false);
  assert.throws(() => paymentCallbackUrl(), /VETO_PUBLIC_ORIGIN_NOT_CONFIGURED/);
});

test("payment callback URL is pinned to configured origin and ignores request Host", () => {
  configure();
  process.env.VETO_PUBLIC_ORIGIN = "https://vetaintelligence.com/some/path";
  assert.equal(paymentCallbackUrl(), "https://vetaintelligence.com/api/payments/now/ipn");
});

test("NOWPayments IPN signature is validated over canonical sorted JSON", () => {
  configure();
  const payload = {
    payment_status: "finished",
    order_id: "veto_pro_monthly_test",
    payment_id: 123,
    nested: { z: 2, a: 1 },
  };
  const canonical = JSON.stringify({
    nested: { a: 1, z: 2 },
    order_id: "veto_pro_monthly_test",
    payment_id: 123,
    payment_status: "finished",
  });
  const signature = createHmac("sha512", "test-ipn-secret").update(canonical).digest("hex");

  assert.equal(verifyNowPaymentsIpn(payload, signature), true);
  assert.equal(verifyNowPaymentsIpn(payload, `${signature.slice(0, -1)}0`), false);
  assert.equal(verifyNowPaymentsIpn(payload, null), false);
});
