# VETO Global / Dynamic SEC Issuer Universe — 23 Nov 2026

## Scope and rationale
- Existing VETO Invest/SEC filing processor and DCF engine in #920 / #925 accepted only three featured companies: AAPL, MSFT, NVDA. They remain as resilient **featured examples**, not a ticker-universe restriction.
- This change extends **the same** data path, not another DCF or XBRL implementation, by resolving issuer names and CIKs through the SEC official `company_tickers.json` file, available at https://www.sec.gov/files/company_tickers.json.
- Companyfacts remains the exact public SEC `https://data.sec.gov/api/xbrl/companyfacts/CIK##########.json` source, with a registered contact User-Agent and bounded server-side fetches. The existing annual 10-K/10-K/A source identity, accession, filed-date and metric validation is reused unchanged.

## New read-only workflow
1. `GET /api/charts-sec-issuers?q=<company or ticker>`: official ticker + CIK + company-name lookup, cached on server; returns up to 35 candidates with strict ticker validation and no credentials exposed.
2. `GET /api/charts-invest-filings?symbol=<official ticker>`: featured companies use legacy proven CIK fallback; others must resolve the exact ticker in the SEC directory; no user-supplied CIK or upstream URL.
3. SEC companyfacts is then requested by the **resolved** CIK, not ticker interpolation. The existing `annualStatements` function ensures returned companyfacts CIK exactly matches the expected issuer. Cross-company substitution fails.
4. VETO Invest UI offers issuer-name search and source-backed annual reports, maintaining the existing DCF/reverse DCF and preferred annual period. Existing asset profiles link to Invest for catalog equities and ADRs, but not ETFs/ETPs.
5. Missing issuer, unsupported fact tags, 10-K not present, SEC unavailable or unconfigured SEC User-Agent remain explicit unavailable outcomes. **A ticker/CIK match does NOT mean all the desired financial statements exist.**

## Ownership / other chats
- Parent #934 Treasury Rates Desk → #932 World Macro → #927 public crypto universe → #925 integrated core, all **unmodified** except the scoped SEC Invest paths.
- #935 merged Global/Markets/Scalp candidate includes #925/#926/#927/#928/#930/#932 but **not** the separately stacked #934 Treasury or this PR. Do not merge these in reverse order. Before release, reconcile #935's current exact HEAD and all subsequent changes.
- #933 VETO AI's SEC point-in-time benchmark uses separate Python model-research code, not the investor-facing statement processor. It stays independent.
- #931 server market-data gateway, #926/#928/#930 exchange Scalp, #910 EYE, #913 Exchange Command, merged #915 HELIX, #923 AI model lab are out of scope. No order routes, execution permissions, broker credentials, Render, production domains, Supabase or billing changes.
- Functional coverage is SEC-listed issuers with compatible US-GAAP annual 10-K XBRL. Global stock market **prices** and non-U.S. annual IFRS statements are separate future feeds.

## Verification
- New fixture tests `tests/veto-sec-issuer-directory.test.mjs` integrated into existing `tests/veto-invest-filings.test.mjs`. Exact CIK mapping, collisions, malformed input, source mismatch, matching issuer and non-tradable GET endpoint are covered.
- Pure-directory parser behavior evaluated in isolated JavaScript: TSLA, JPM, name search, invalid tickers, collision exclusion, exact-only result all passed.
- **Not yet certified:** repository Node test command, TypeScript client/server check, Nitro production build, live SEC HTTP from Render, mobile/desktop Chromium, Fold 5 device, authenticated account QA, source fair-access monitoring. GitHub Actions startup failures from unrelated Vercel checks are not evidence of a passing build.
- No production deployment. Draft PR only.

## Deployment constraints
- A truthful SEC HTTP `VETO_CHARTS_SEC_USER_AGENT` value containing operator name and contact email remains required; do not use a dummy email or embed one in code.
- Source polling is server-cached (directory 6h; companyfacts 1h), with brief failed-request cooldown. Do not exceed SEC fair-access thresholds, and never represent issuer filings as real-time market prices.
