# Binance Spot pilot

This release has a separate execution path for a single owner-confirmed Binance Spot IOC limit order. Exchange account enrollment for real-money access remains an operator-controlled procedure. The ordinary Connect Mainnet form stores a read-only credential and leaves the account pending.

The operator records the intended venue, account and key version, symbol, direction, exact quantity and limit price, maximum notional and short expiry in the private approval ledger. The authenticated owner reviews the exact terms and confirms them. A signed preview binds the confirmation to these terms. Preparation, the durable dispatch claim and execution reject expired, revoked, changed or already consumed approvals. A send requires fresh quote, venue constraints, unborrowed Spot funds and a key with trading access, no transfers or withdrawals. The daily pilot cap is 100 USDT and the per-order cap is at most 25 USDT. No automatic retry follows an uncertain response. Reconciliation uses the original order identifiers.

The application requires source certification plus both existing server release flags to send Mainnet orders. The source certification remains disabled while the production-backed rollout is pending. The new SQL requires the reviewed base Spot preparation migration and preserves the Testnet API guard. The new migration is tested locally in PostgreSQL and no Mainnet funds or provider orders are used during QA.

Testnet is visible only to Charts operators configured by `VETO_CHARTS_EXCHANGE_TESTNET_ENABLED=true` and the server-side `VETO_CHARTS_TESTNET_OPERATOR_IDS` UUID allowlist. This does not change Paper Trading availability. Existing owner-scoped reconciliation and revocation remain available.
