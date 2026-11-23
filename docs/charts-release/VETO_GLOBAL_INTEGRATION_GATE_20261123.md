# VETO Global · integration gate

23 November 2026. This isolated candidate combines the audited VETO Charts Render LABS release with the Global Markets, Invest, Scalp, Portfolio and IPO work. The primary production baseline verified at the beginning and after QA was `ffdffb47165f4820ff82f228d87a1c2f30c491fb` on `release/veto-charts-v134-production-candidate-20261111`. Public Charts server health agreed with the Render deployment record. Render startup and rollback remain on the existing Charts service.

## Integration graph

1. [#918](https://github.com/margaryanlabs/decision-command/pull/918) has the source foundation, research routes and 89-entry asset directory.
2. [#919](https://github.com/margaryanlabs/decision-command/pull/919) verifies exact listing and feed identity, separates ETPs, hardens the ECB path and adds the requirement matrix.
3. [#920](https://github.com/margaryanlabs/decision-command/pull/920) adds annual SEC statements, DCF and reverse DCF.
4. [#921](https://github.com/margaryanlabs/decision-command/pull/921) adds source-backed Scalp DOM, executions, flow metrics and in-session replay.
5. [#922](https://github.com/margaryanlabs/decision-command/pull/922) adds an isolated allocation and stress editor.
6. [#924](https://github.com/margaryanlabs/decision-command/pull/924) adds the SEC registration-filing radar and a shared bounded SEC client.

The common ancestor was `c92025711cd465c2ad50cdaf48a227d0bace455a`. GitHub diff comparison found 41 delivery paths and nine separate production-release paths with zero overlaps. The integration commit preserves both histories. Each changed source was reviewed on its owning draft before assembling the combined tree. Generated route types were recreated by the normal build.

## QA evidence

- The combined candidate ran `npm run qa:charts-v134-candidate` to completion. 734 tests passed, covering Charts, Academy, comparative charts, responsive layout, account isolation, auth, billing/commerce, spot guardrails, member sessions and production-format SSR. The source and chart build use the commercial Charts configuration.
- Separate runs passed six Invest, three Portfolio, three IPO and eighteen existing order-flow tests. Real Chromium verified the corresponding product interactions and layouts at the documented widths. The native device acceptance matrix still needs a physical Fold 5 and physical touch/orientation testing.
- GBP/USD was independently recalculated from the actual ECB 20 November observations, 1.0990 USD/EUR and 0.83735 GBP/EUR. The app returned 1.3124738759180747 and 120 date-aligned observations. Apple, Microsoft and NVIDIA returned verified annual CIK filings. The latest IPO sample returned 45 records across five SEC daily indexes.
- Scalp used real Hyperliquid venue frames. Direct Node transport and Chromium through the QA relay confirmed fresh L2 snapshots and trade prints. Venue accuracy outside this source and browser-direct production connectivity remain open.
- Public Auth settings, anonymous Paper privacy and unauthenticated private SSR boundaries passed. Authenticated owner sign-in, billing and account/exchange end-to-end acceptance require an existing approved QA session. No connected account was used for a test trade or a new checkout.
- The local release mirror excludes 70 historical documentation screenshot binaries. Runtime, build and test source files were reconstructed from GitHub-verified blob hashes. The integration tree retains the full repository history.

## Retrospective decisions

| Earlier requirement | Current verified mapping | Remaining receipt |
| --- | --- | --- |
| 11 Nov product isolation, Paper is virtual, separate Charts and Intelligence databases | Current release reports Charts-only identity. V132 confirmed anonymous Paper privacy. All new server routes in this candidate serve research reads. | Owner Paper history and approved execution need authenticated acceptance. |
| 21-23 Nov Charts and Financial OS work required comparison controls, WAIT/LONG/SHORT and decision traceability | #907 and #911 landed on the active release line. The combined candidate preserved their code and existing regression suites passed. | V176 owner Replay/storage, historical depth and real background alerts still need evidence. |
| 22-23 Nov Fold, phone, tablet and locale requirements | #908 and #909 merged. New UI verified EN/RU and desktop/mobile widths with English public defaults. | Physical Fold and professional new-screen translations beyond EN/RU. |
| 23 Nov macro and cross-asset evidence, historical comparisons and counterhypotheses | #910 stayed open and advanced to `3c955cfd2ce845ee11b0650e3bd5b59f2661cd60`. Its Render QA deployment was `e0eaee0e188af7c5ece9100758f4646931cb3c4b` and returned the official macro endpoint successfully. | The two SHAs differ. Verify the current combined Eye diff before release and keep historical comparator and source limits explicit. |
| HELIX and exchanges must reflect actual authorization, venue and fills | #913 and #915 remain separate drafts. Both touch the live-trading lab and all three parallel drafts use shared package scripts. | Merge the script changes deliberately and review the shared exchange-lab diff together. Verify real per-account entitlements on approved accounts. |
| Proprietary VETO AI research and independent model validation | The parallel #923 adds the governed model lab and operator registry with an isolated research-service diff. | Review the #923 tests and exact independent benchmark evidence before recording model promotion or trading readiness. |
| Readiness must reflect current evidence | GitHub, Render, the supplied blueprint, and retrieved dated chat excerpts were used. Some historical claims referred to superseded releases. | The complete private transcripts of all related work were unavailable. |

## Remaining scope and gate ownership

| Area | Status | Priority and next action |
| --- | --- | --- |
| Instrument registry and licensed chart data | PARTIALLY IMPLEMENTED / BLOCKED BY EXTERNAL DEPENDENCY | P0. Acquire written redistribution scopes and vendor credentials for non-crypto data. Confirm exact page, venue, contract and interval mappings. Certify corporate actions, session calendars and exchange timestamp semantics before adding Trade chart adapters. |
| Decision architecture and Trade | PARTIALLY IMPLEMENTED | P1. Reuse Decision Cockpit and Evidence Passport. Extend venue-neutral observation, invalidation and multi-asset context, then add the journal-to-outcome receipt once storage is certified. |
| Scalp | PARTIALLY IMPLEMENTED | P0 for a live rollout. Verify venue usage rights and hosted browser connectivity. P1 for provider-sequenced L2/L3, historical licensed replay, risk scanning and approved execution. |
| Invest | PARTIALLY IMPLEMENTED | P0 for rollout: approved monitored SEC contact in Charts Render. P1 for more listings, quarterly/TTM reconciliation, peers, filings-based segments and saved theses. |
| Portfolio | PARTIALLY IMPLEMENTED | P1. Add connected-versus-research ledgers, cashflows and base-currency rules. Certify dated prices/FX before TWR/MWR, risk factors, attribution and optimization. |
| Global Intelligence | PARTIALLY IMPLEMENTED | P1. Forward-check #910's current SHA and reconcile its script changes. Cross-asset relationships require aligned historical prices and point-in-time macro revisions. |
| IPO and research | PARTIALLY IMPLEMENTED | P1. Join offering amendments by file number and distinguish registration, effectiveness, confirmed listing and post-listing evidence. Add memo export, portfolio links and research versioning. |
| HELIX additional brokers | BLOCKED BY EXTERNAL DEPENDENCY | P0. Confirm broker account eligibility and application permissions. Keep new connectors at preview/sandbox stage until checks cover contract mapping, margin, per-account permissions, reconciliation and emergency controls. |
| International design, device and release acceptance | PARTIALLY IMPLEMENTED | P0. Run the confirmed integration SHA on Render LABS with approved data configuration and authenticated QA. Review current parallel PRs, device results, accessibility and rollback into the production gate. |

Production route changes, money movement and new Live authorization require the release conditions in the mission. This candidate stays a draft until those applicable gates pass.
