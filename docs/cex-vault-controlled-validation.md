# Controlled production validation: Binance and Bybit vault

Use a newly created, disposable exchange sub-account or test account. Never use a
customer key, a key with assets, or a key that has Trade, Transfer, Futures,
Margin, or Withdraw permissions.

## Preconditions

1. Sign in as a dedicated VETO test user.
2. Create one API key per venue with read-only/account-read permission only.
3. Do not IP-whitelist unless the venue configuration supports VETO's current
   hosted egress model.
4. Keep the secret in a password manager until the form accepts it; do not paste
   it into browser devtools, chat, analytics, or logs.

## Per venue

1. Open **Connections** and connect the key.
2. Confirm the UI reports verified read-only evidence and never displays either
   key value after submit.
3. Refresh the connection. Confirm a new verification timestamp and no trade or
   withdrawal capability.
4. Rotate to a second read-only test key. Confirm the old secret is no longer
   usable by refresh.
5. Disconnect. Confirm refresh returns no active connection and the encrypted
   Vault secret has been deleted.
6. Repeat the same operation after opening a second VETO user. Confirm that
   user's status has no connection and cannot operate the first user's opaque
   reference.

## Negative controls

- Binance key with Spot/Margin/Futures/Transfer/Withdrawal capability must be
  rejected before storage.
- Bybit key with readOnly=0, Trade, Transfer, Order, Position, or Withdraw
  permission must be rejected before storage.
- Invalid key and a venue timeout must return a degraded/rejected state and
  create no credential.
- Reuse an idempotency key only with the same request; a different request must
  be rejected.
- Temporarily remove the server Vault/service secret only in a non-production
  environment; the endpoint must return VAULT_UNAVAILABLE and accept nothing.

Record only timestamps, opaque refs, response codes, and test-account IDs in the
release log. Never record raw API keys or secrets.
