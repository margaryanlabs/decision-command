# VETO GLOBAL V235 — explicit integration and release gate · 2026-11-23

**First parent**: integrated Global/Markets/Scalp #935, `8cf53f182e4334c26bb02e4371ef16cf14d82645`.
**Second parent**: feature stack #934 Treasury + #936 dynamic SEC Invest, `053c2add85e6a3fc494fdf1d38b0bccfc1f8a103`.

## Merge method
A new integration branch includes 7 new official Treasury Desk files, 5 new SEC issuer files, 6 modified existing SEC Invest files and 3 surgically patched research/World Macro navigation files.
The 6 existing SEC Invest files on the #935 source were independently verified to be blob-identical to their pre-#936 baseline. No other #935 file was replaced.
Critically, the source-only Rates UI from the old stack was **not** copied wholesale: the #935 Markets `requestUrl`-keyed race fix and World Macro locale-number formatting fix were preserved, with only new Treasury navigation added.
The final commit has both histories as parents and explicit manual conflict resolution.

## Features and truth
- Existing #935: Kraken/Coinbase dynamic USD spot catalogue; Binance/Bybit/OKX/Kraken/Hyperliquid Scalp; World Bank WDI; HELIX V231 untouched.
- Treasury: official published daily par yields (1M–30Y), dated historical curves and 2Y/10Y, 3M/10Y reference spreads.
- SEC Invest: SEC dynamic ticker/CIK directory, exact identity and original accession-checked Company Facts 10-K/10-K/A financials, existing unchanged DCF; no automatic claim of coverage for all issuers.
- Published macro and Treasury yields are NOT live executable spot/futures quotes. No broker order routes, payment, Supabase or Render release settings touched.

## Test evidence and remaining gate
The #935 PR reports 763 passed tests, TS check, Nitro SSR and responsive Chromium **for #935 alone**. This merge includes new code and requires fresh acceptance before merging into its release branch.
Source-only parser smoke passed during earlier feature branches (Treasury values/spreads plus invalid dates, SEC ticker CIK ambiguity).
Required on exact integrated SHA:
`node --experimental-strip-types --test tests/veto-us-treasury-rates.test.mjs tests/veto-invest-filings.test.mjs tests/veto-global-v235-integration.test.mjs`
plus both TypeScript targets, full Charts V134 QA, Nitro SSR, read-only SEC/Treasury HTTP QA, visual/mobile/physical Fold5, updated parallel branch conflict review and explicit Render LABS hosted QA.
Existing unrelated Vercel startup-failure statuses are not evidence of successful tests. No production change.
