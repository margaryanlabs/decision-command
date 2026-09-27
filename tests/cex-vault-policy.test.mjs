import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { isBinanceStrictReadOnly, isBybitStrictReadOnly } from "../supabase/functions/veto-exchange-vault/permission-policy.ts";

test("Binance accepts only confirmed read-only permissions", () => {
  assert.equal(isBinanceStrictReadOnly({ enableReading: true }), true);
  assert.equal(isBinanceStrictReadOnly({ enableReading: true, enableSpotAndMarginTrading: true }), false);
  assert.equal(isBinanceStrictReadOnly({ enableReading: true, enableWithdrawals: true }), false);
  assert.equal(isBinanceStrictReadOnly({ enableReading: false }), false);
  assert.equal(isBinanceStrictReadOnly(null), false);
});

test("Bybit rejects trade, withdrawal, transfer, order and position capabilities", () => {
  assert.equal(isBybitStrictReadOnly({ readOnly: 1, permissions: { Spot: ["ExchangeHistory"] } }), true);
  assert.equal(isBybitStrictReadOnly({ readOnly: 0, permissions: {} }), false);
  assert.equal(isBybitStrictReadOnly({ readOnly: 1, permissions: { Spot: ["SpotTrade"] } }), false);
  assert.equal(isBybitStrictReadOnly({ readOnly: 1, permissions: { Wallet: ["Withdraw"] } }), false);
  assert.equal(isBybitStrictReadOnly(null), false);
});

test("vault edge contract fails closed and never sends secret material in a response", async () => {
  const source = await readFile(new URL("../supabase/functions/veto-exchange-vault/index.ts", import.meta.url), "utf8");
  assert.match(source, /setTimeout\(\(\) => controller\.abort\(\), 8_000\)/);
  assert.match(source, /if (!url || !publishableKey || !serviceKey)[\s\S]*VAULT_UNAVAILABLE/);
  assert.match(source, /vault_store_credential/);
  assert.match(source, /vault_revoke_credential/);
  assert.match(source, /vault_load_credential/);
  assert.doesNotMatch(source, /reply\([^\n]*apiSecret/);
  assert.doesNotMatch(source, /reply\([^\n]*api_secret/);
});

test("database contract binds every credential operation to a user and preserves revoke/idempotency barriers", async () => {
  const migration = await readFile(new URL("../supabase/migrations/20260924100000_secure_exchange_credential_vault.sql", import.meta.url), "utf8");
  assert.match(migration, /user_id uuid not null references auth.users/);
  assert.match(migration, /primary key \(user_id, operation, idempotency_key\)/);
  assert.match(migration, /where user_id = p_user_id and venue = p_venue/);
  assert.match(migration, /delete from vault.secrets where id = v_secret_id/);
  assert.match(migration, /revoke all on function veto.vault_load_credential/);
  assert.match(migration, /grant execute on function veto.vault_load_credential\(uuid, text\) to service_role/);
});
