# PCC-05A — explicit asset-only AI handoff / private context boundary

Source inspection: PCC baseline 7653c43459bd9c411a19ae7803249f3a57375dd5; AI private API lineage 914f3254e8f732bf75eb71ce3c695d5d727afd88. Both existing /api/veto-synapse implementations authenticate Charts bearer and require VETO_SYNAPSE_OPERATOR_IDS. AI dialogue / contextual-agent contracts do not accept a consumer's Charts decision receipt or portfolio context; research gateway credentials are service-only. Public AI route in PCC baseline accepts BTC, ETH, SOL as navigation context and returns public readout. Later AI lineage has a separate operator-gated dialogue. No operator allowlist, API origin, key, AI service, or release flag changed.

Implemented: a visible asset-only navigation choice on verified owner memory (journal and overview), exact BTC/ETH/SOL allowlist, no-referrer navigation, no private data in query, no auto-submit, no persisted consent, no AI calls initiated by the account. Existing workspaces panel links to journal. This is NOT private financial intelligence activation.

## PCC-05B integration gate (BLOCKED pending approved consumer API contract and aligned AI release)

1. AI department must expose a separately authorized consumer analysis capability; preserve existing operator/Synapse boundary. The customer session must be verified server-side; derive actor from verified identity, never caller-supplied user id.
2. Explicit per-request scope and consent for decision memory first. Read owner receipts via existing server repository; use validated bounded point-in-time projection. Reject unknown fields, foreign IDs, stale/invalid receipts and unsupported scopes. Never accept client-provided evidence as trusted.
3. Keep market facts separate from owner decision records; return source receipt references, timestamps, coverage and limitations. No execution authority, risk-setting write, exchange credentials, API keys, free-form private payload, or default external planner forwarding. No conversation storage absent independent consent.
4. Integrate existing Market Brief, Challenge and Financial Memory on approved private API, not a duplicate AI engine. Test revoked session, cross-owner receipt, consent missing, access denied, source unavailable, prompt injection, no external disclosure, and replay point-in-time boundaries.
5. Other scopes (watchlist, trading journal, risk, portfolio) require separate server ownership and consent acceptance before activation.

No new endpoints, paid resources, databases, production deployment, merge or live trading. Native tests/build and actual AI end-to-end remain unverified. Source-contract checks are not runtime evidence.
