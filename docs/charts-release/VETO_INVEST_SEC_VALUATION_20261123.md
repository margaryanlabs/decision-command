# VETO Invest · annual financials and valuation

Status: **IMPLEMENTED / QA PASSED** for scoped public filing research and DCF scenarios in the isolated candidate.

## Flow

`/asset/AAPL`, `/asset/MSFT` and `/asset/NVDA` link to `/invest?symbol=...`. The route carries the same symbol back to the market profile. The browser calls a read-only Charts API backed by SEC's Company Facts data. The server resolves an explicit CIK mapping, caps the payload, requires a contact-bearing User-Agent, guards the filing cutoff and caches repeated requests. No SEC account or key is needed.

The annual table joins observations by issuer, currency or per-share unit, exact fiscal dates, filing date and accession. The source link identifies the single filing used for every value in the selected period. Comparative data can come from a later filing. Missing or conflicting facts appear as unavailable. Free cash flow equals cash from operations minus capital expenditure from that same filing and period.

The DCF form uses user-entered unlevered FCF, forecast growth, forecast horizon, discount rate and perpetuity growth. It discounts each yearly flow and the terminal value to show enterprise value. An explicit net debt input makes the equity bridge available. Reverse DCF solves for a constant annual growth rate using a user-entered target enterprise value and the same discount, terminal and horizon assumptions. The reported operating cash flow measure has no automatic path into unlevered FCF assumptions.

## Evidence

- Six filing and valuation tests cover periods, amendments and lookahead, unit and accession consistency, the enterprise/equity bridge, an independently derived known perpetuity and reverse growth recovery.
- TypeScript and Vite/Nitro build passed.
- Live SEC responses were verified for all three issuers. Apple FY ended 2026-09-26 referenced accession `0000320193-26-000026`, revenue USD 478.834 billion and derived FCF USD 136.056 billion. Microsoft and NVIDIA returned separately verified CIKs and dated filings.
- Browser QA exercised the exact market/invest link roundtrip, fiscal-period changes, EN/RU, and responsive layouts from 320 to 1440 px. The routed API returned an explicit unsupported state for unmapped securities.

## Deployment and remaining coverage

- Provision `VETO_CHARTS_SEC_USER_AGENT` on Charts Render with the approved application identity and monitored contact email before opening the deployed SEC route. The endpoint reports an unavailable status when this configuration is absent.
- Expansion to quarterly, TTM and restatement comparison, industry peer multiples, company descriptions, thesis storage and investor/trader views remains separate. EV-based market multiples depend on matching valuation-date and listing prices under an approved market data entitlement.
- [SEC EDGAR APIs](https://www.sec.gov/search-filings/edgar-application-programming-interfaces)
