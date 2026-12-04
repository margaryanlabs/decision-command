# VETO Research · SEC filing radar

Status: **IMPLEMENTED / QA PASSED** for online discovery of recent SEC registration statements.

`/ipo` reads the five most recent New York weekdays from the official SEC daily EDGAR master indexes. The data model verifies the filing date, issuer CIK, allowed SEC form, accession and EDGAR archive path. Filters cover company name, CIK and each form. S-1/A and F-1/A display as amendments. Registration can represent an IPO, other offering, or resale registration. A named offering's status requires additional filing-level evidence.

The data source displays availability for every index date. The feed is bounded to 200 events and cached. Invest and IPO share the read-only SEC client and identifying application contact. The SEC setting is deployed only on the Charts environment.

## Verification

- Parser tests cover quarter boundaries, New York weekend behavior, registration forms, deduplication, ambiguous scope and malformed or mismatched paths.
- Real SEC endpoint returned 45 qualifying events from five daily indexes, including 15 on 20 November 2026. Chromium verified CIK and form filters, index coverage, the Invest-to-Radar link, and responsive layouts from 320 to 1440 px.
- The shared SEC client reproduced Apple's FY 2026 annual revenue in the Invest regression. Both were compiled into the Vite/Nitro candidate.

Remaining: warrant/share classes, dilution, prospectus amendments grouped by registration file number, offering calendar with confirmed listing dates and post-listing returns. Enabling the SEC routes on Render needs an approved and monitored application contact for `VETO_CHARTS_SEC_USER_AGENT`.

[SEC guide to EDGAR index files](https://www.sec.gov/search-filings/edgar-search-assistance/accessing-edgar-data)
