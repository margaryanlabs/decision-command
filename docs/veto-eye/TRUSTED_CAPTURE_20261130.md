# EYE-010.2 — Server capture integration

Existing first-party world-feed server loader records fresh normalized NASA/USGS snapshots at server collection completion, with exact receipt-time and count binding. Cache hits and browser fallback do not record. Partial source failure is distinct from a valid empty feed. Reject inconsistent data, conflicting IDs, duplicate/regressed capture times and future observations. Read-only projection supports an explicit research cutoff and retention status.

Bounded process-local buffer, maximum 256 captures, no background scheduler, new provider, paid resource, migration, public history endpoint or user data. Restart/instance changes discard or split history. Captures occur on existing server requests only; no promise of continuous or durable collection. No independent upstream authentication beyond existing server feed validation. Reader not yet wired to UI. Best-effort capture must not break existing observation endpoint.

Local Node 22.16.0 fixture acceptance: 12/12 (six existing history, six new capture tests). Full TanStack server integration, TypeScript build, live feed and browser acceptance pending. Next: explicit source cross-references, then durable approved persistence and replay integration.
