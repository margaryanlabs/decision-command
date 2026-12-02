# AI-V3-031 — Data rights admission (HOLD for production)

Reviewed 2026-12-01, public source documentation only. No licence granted or reviewer decision fabricated. Current V3 pilot is operator-only current research, not commercial redistribution, archive ingestion, training or export. Existing product routes remain unchanged; their broader rights review is still required.

| Source | Scope candidate | Official evidence / outstanding review |
|---|---|---|
| Federal Reserve Board | publication identifiers, URLs and publisher clock | https://www.federalreserve.gov/disclaimer.htm — exclude non-Board materials, marks and third-party rights |
| BLS CPI, employment, PPI | publication identifiers, URLs and publisher clock | https://www.bls.gov/opub/copyright-information.htm — public-domain agency publications, exceptions for pre-existing copyrighted illustrations; attribution |
| SEC EDGAR company facts | numerical facts and filing references | https://www.sec.gov/about/webmaster-frequently-asked-questions ; https://www.sec.gov/about/developer-resources — public access/reuse and fair access constraints; verify actual capture scope |
| Binance.US, Kraken, Coinbase, Hyperliquid | existing market-data research | REVIEW_REQUIRED for commercial redistribution, retention and derived-data use |
| EIA/FRED, ECB, Treasury, World Bank | existing reference research | REVIEW_REQUIRED per series/source; third-party rights and vintages |
| News, discovery index, social, sentiment, licensed equities, ETF holdings | separate source scope | REVIEW_REQUIRED; not admitted to new V3 EYE/SEC pilot |
| User portfolios, dialogue, memory | actor-scoped private data | No public knowledge or training/export permission implied by access |

Both feature and approval flags remain necessary but insufficient. A trusted operator/deployment review record must be configured in VETO_AI_V3_EYE_RIGHTS_REVIEW or VETO_AI_V3_SEC_RIGHTS_REVIEW. The JSON schema has exactly version (v3-rights-review-v1), scope (EYE_OFFICIAL_METADATA or SEC_NUMERIC_FACTS), purpose (OPERATOR_CURRENT_RESEARCH), reviewId (reference to actual authorized review), expiresMs (integer UTC epoch milliseconds, future and <=90 days). No actual approval record created. Missing, expired, mismatched, or malformed record fails closed. The review reference is a configuration assertion, not cryptographic/legal authentication. Retain actual approval evidence in existing LABS governance; do not put secret or private information into this setting. No automatic permission for external providers, redistribution, training or archiving.

V3 EYE uses narrowly scoped RSS acquisition before projection, separate in-memory cache/in-flight bound to review ID, no GDELT/social/sentiment or narrative history side effect. SEC reuses the existing cache but V3 projection bound to review ID and current validity; original public Invest output preserved. New endpoint flags and review records not changed in any environment. Full native tests, HTTP upstream allowlist/redirect behavior, rights custodian signoff, commercial contract review, existing routes and source-specific storage/export/ML governance pending.
