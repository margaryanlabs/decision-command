# AI-CORE-06B — Bounded hypothesis replay receipt

Extends the existing operator-only hypothesis archive response with an optional structured replay receipt. Reuses its immutable DB-indexed raw/artifact verification and actual Hypothesis Book first-exit evaluator. No new route, provider, storage, paid infrastructure, or trading permissions.

The receipt identifies one matured origin, publication clock, as-of clock, consumed evidence IDs, and SHA-256 fingerprint of the frozen book, path and outcome. Stops reading after the first resolved condition. A complete NO_EXIT outcome requires all 24 subsequent hourly closes. Gaps, late origin publication, and pending outcomes are unscored. The fixed NO_EXIT control is chosen without inspecting outcome; a FLAT rule preference is abstention, not a prediction of no exit. Comparisons refer only to a single resolved directional case, not population accuracy or predictive skill. Fingerprints bind the replay inputs, not external attestation.

Verification on Python 3.13.5: 10/10 isolated archive tests passed, six existing archive methods plus four new methods using the actual evaluate_path and synthetic artifact-reader fixtures. Local module Git blobs matched repository exactly:
- hypothesis_archive.py: 820ea1a5533726942172071d1f8c12844cc1ccdc
- hypothesis_book.py: 754a3ab5fe2fbfa86f9513a0eea055e619dfeeba

Tests cover first exit, full no-exit path, abstention, gaps, pending, late publication, missing/legacy origin, and fingerprint repeatability and sensitivity. No hosted database, object store, public access, live market result, or full repository test claim. No production deploy.

Next: predeclare a bounded cohort of matured origins rather than selecting successful cases, count missing/legacy/gap/pending and abstentions separately, aggregate matched controls only on identical eligible cases, and account for overlapping 24-hour horizons. Keep review-only authority and independent verification gates.
