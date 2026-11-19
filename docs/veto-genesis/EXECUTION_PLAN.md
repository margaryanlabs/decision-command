# Genesis, Synapse and HELIX implementation

Owner approval, 20 November 2026, Tbilisi. Target is Balanced Professional Research with Learning VETO Intelligence and one operator-first VETO AI.

| Dependency | Implementation | Release evidence |
|---|---|---|
| Release lineage | Integrate the current Charts/Fold and HELIX Quantum candidate from #853 with the Mainnet stack from #854. Use the current Render release as the comparison point. | Review conflicts, rebuild Charts SSR, verify owner and guest flows, record the integrated SHA. |
| Intelligence data | Versioned Binance Spot and USD-M history for BTC/ETH. Immutable Parquet in S3-compatible storage and DuckDB in a separate worker. Dedicated transactional PostgreSQL. | Checksums, timestamp/coverage tests, independent reproduction of Q-002, backup and restore. |
| Research and Learning | Isolated lease-based jobs, frozen time splits, independent scoring, costs and evidence. Checked feature availability and candidate-only training and evaluation. | Reproducible artifacts, closed-period controls and review record. A negative result is a valid result. |
| Synapse | SSR-verified operator identity, private research API, bounded tool calls, RU/EN context in Charts and HELIX and Research Workspace. | Tenant isolation, denied actions, visible sources, model-provider failure and skipped-trade explanation. |
| HELIX | Reuse the Binance Spot automation vault, mandate, idempotent ledger and perpetual reconciliation groundwork. Bind any decision producer to scope, strategy release and fresh observations; dry-run and reconcile against HTTP fixtures. | Independent execution and approval evidence, revocation, recovery, exchange-backed acceptance separately authorized. |

Current production is veto-charts-live, Frankfurt, Starter, SHA 311d090f87e3e1c445c2e1c5bb47d40bb9cb4464. The latest Mainnet source includes groundwork beyond the prior audit, including Spot automation and a perpetual worker. The worker receiving role and a source-controlled trade certification are independent.

Scheduled research discovery, execution, and model training use separate roles. Research and Copilot do not receive exchange keys or order routes. The Research API may propose work, and owners confirm by server-scoped operation. No runtime activation is implied by adding source or Draft PR.

## Preliminary cost before provisioning

Public plan examples in USD per month. Prices exclude taxes, usage overages, paid feeds and backup charges.

| Item | Starting configuration | Estimate |
|---|---|---:|
| Existing Charts | Render 0.5c-512mb | $7 already selected |
| Research worker | Render 1c-2g, PostgreSQL polling and periodic ingestion | $25 |
| Private Research/Synapse API | Render 0.5c-512mb, lightweight request gateway | $7 |
| HELIX worker | Render 0.5c-512mb, separately gated origin and recovery | $7 |
| Execution Postgres | Render Basic-1gb example, physically separate from Research and Charts | $20 |
| Research Postgres | Render Basic-1gb example, 2.5 GB included | $20 |
| Optional scheduler | Render cron starter at up to 6,250 min/mo. Omit if the worker schedule is sufficient | $1 minimum |
| Object storage | R2 Standard, 25 GB average after 10 GB allowance, operations within allowance | $0.23 |
| LLM | 1,000 operator requests, 5,000 input and 1,000 output tokens per request | $8.25 |

Illustrative incremental baseline **$87.48/month** without a separate scheduler, assuming listed DB/features fit and no overages. The already active $7 Charts service makes the example **$94.48/month**. Request approval after sizing, backup verification and connector/provider choices. Set workload caps independently. PostgreSQL, Parquet and DuckDB are the default choice pending benchmark. Add a hot analytics engine when query/ingestion evidence crosses measured service targets.

[Render pricing](https://render.com/pricing) · [Background workers](https://render.com/docs/background-workers) · [Cron](https://render.com/docs/cronjobs) · [R2 pricing](https://developers.cloudflare.com/r2/pricing/) · [LLM rates](https://developers.openai.com/api/docs/models/gpt-5.4-mini)
