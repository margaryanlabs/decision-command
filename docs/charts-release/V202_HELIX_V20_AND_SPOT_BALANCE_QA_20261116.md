# VETO Charts V202 — HELIX V18–V20 integration and signed balance hardening
_16 November 2026 · source-only QA candidate · Draft PR #840_

## Git ancestry and collision prevention

Integrated the exact HELIX PR #830 HEAD
`88adc1397653dd664d7a5de0350cb19303075adf`
over its previous frozen base
`9e36befbe41479576402326d26d6a226e0dac249`
using verified source Git blob SHA equality for every changed file
other than `package.json`. No non-package path had independent edits
in our integration branch. The package test suite was manually reconciled
to preserve all VETO Charts Exchange, offline QA and the independent
HELIX QA-auth tests.

Merge commit:
`62be96e75a52458b8e6fb48a444f459987f71a95`.

HELIX V18–V20 changes:
- Limit fictional protective Paper exits if observed book-side depth
  cannot cover the modeled close notional.
- Keep funding timeline verification and new Paper funding entry OFF
  unless a fully reconciled settlement schedule is independently proven.
- Surface owner-bound Paper risk snapshots and protection history.
- Preserve `HELIX_FUNDING_LEDGER_VERIFIED=false`; all source-only
  evidence and funding cashflows remain modeled, not real exchange money.
- Integrated HELIX test suite grew to 21 files. Added V18–V20 checks
  to the dependency-free V202 offline suite (16 files total).

## V202 signed balance DoS protection

The signed spot balance evaluator accepted decimal strings of unbounded
length before converting them with BigInt. A malformed 64KB venue result
could create disproportionate CPU/memory work. Now all four decimal
inputs (free base, free USDT, order quantity and limit price) must fit:
- maximum string length 50,
- at most 32 significant decimal digits,
- at most 18 fractional places,
- canonical nonnegative decimal syntax.

The 2% order-side fee/slippage reserve, exact BigInt comparison,
freshness rules and BUY/SELL checks remain unchanged.

Exact remote source Git blob:
`src/domain/veto-charts-spot-funds.ts` =
`910d7a3e1ff56744ae15202d4984fba12af02be2`.

**Independent local runtime evidence:**
- Manually copied the complete module to an isolated Node.js 22.16.0
  environment and verified the file with `git hash-object`:
  **EXACT_GIT_BLOB=PASS**.
- `tsc --noEmit --strict --target ES2022 --module NodeNext
  --moduleResolution NodeNext --skipLibCheck
  --allowImportingTsExtensions`: **PASS** on the exact module.
- `node --experimental-strip-types --test`: **7/7 PASS**
  (valid BUY and 2% reserve; SELL overdraw; 60,000-character attack
  input; hostile quantity/price; 18-place numeric precision; old/future
  balances; mismatched account/symbol).
- Added two corresponding tests and a truthful-unreleased-order
  UI assertion to the mandatory
  `tests/veto-charts-spot-gates.test.mjs` source.

## REST API source validation

Official Binance order query permits both `orderId` and
`origClientOrderId`, and checks their agreement:
https://github.com/binance/binance-spot-api-docs

Official Bybit realtime and history APIs prioritize `orderId` when both
IDs are supplied, and the order-history data can lag after a server
restart. Therefore a missing realtime row must not be interpreted as
a cancelled order:
https://bybit-exchange.github.io/docs/v5/order/open-order
https://bybit-exchange.github.io/docs/v5/order/order-list
https://bybit-exchange.github.io/docs/v5/error

The current adapters preserve these safeguards. Unknown provider
outcomes stay UNKNOWN with the immutable client-order ID. No API
credentials, signed venue operations or actual testnet fills were used
during this research.

## Remaining mandatory gates

Actual full monorepo `npm ci`, 16-file offline test execution,
21-file HELIX suite, entire SSR/TypeScript build, browser and mobile
visual QA, two-session PostgreSQL lock contention, two-user Supabase
Auth/RLS, and real three-venue signed TESTNET execution **have not
been run as a complete application**.

The two proposed Charts SQL safety functions are still REVIEW ONLY.
Without them, V202 fail-closed blocks TESTNET order submission and
key rotation. Real-money and HELIX funding remain explicitly OFF.

No deployment, persistent SQL mutation, payment activation,
GitHub Actions, Render, production key or domain change was performed.
