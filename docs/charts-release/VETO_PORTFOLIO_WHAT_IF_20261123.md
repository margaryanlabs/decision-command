# VETO Portfolio · What-if allocations

Status: **IMPLEMENTED / QA PASSED** for the scoped USD long-holdings scenario lab.

- `/portfolio-scenarios` compares a base allocation and a proposed allocation under a consistent, user-entered price shock by instrument. Supported inputs begin with seven selected U.S. equities and funds. Amounts are entered in USD and tied to the exact canonical instruments.
- VETO Invest passes the selected symbol into What-If. The authenticated Portfolio page links to the workspace. Each scenario position can open its corresponding public market profile.
- The model enforces unique IDs and finite nonnegative capital. It computes concentration, individual shock contribution, weighted return and ending value. Zero capital withholds an undefined result for that scenario.
- The browser workflow has no connection to orders, positions or account writes. Values are hypothetical inputs, local to the open editor.

## Proof

Three deterministic tests and a real Chromium check validate the arithmetic, add/remove, asset handoff, explicit rejection at a shock below −100% and ten responsive widths. TypeScript and Vite/Nitro build passed. For the QA inputs, a 75% AAPL / 25% TLT base allocation stressed to USD 8,625. A 30% / 70% allocation stressed to USD 9,750 under the same user-supplied price changes.

Transaction ledger, multi-currency valuation, fees, leverage, benchmark-relative results, historical risk, optimization, contribution/withdrawal and saved scenarios remain outside this scoped release. Using actual portfolio observations and security prices requires verified account storage and market data rights.
