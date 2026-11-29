# AI-044 — Private runtime acceptance, HOLD

Candidate parent: 888534ea824667c49a9a3624cc6ce0aaf392e63c. Render read-only verification on 2026-11-29:
- Worker dep-dbvntguk1f9s73fcanhg and API dep-dbvntgflk1mc739v77ig both live on 282dc720d56cc9d0ac3c6d36c77a2839bc65f969 (2026-11-19), not AI-043.
- Worker heartbeat logs observed 13:21–13:50 UTC on November 29, not new observer evidence.
- Genesis acceptance PostgreSQL metadata available; migrations 002–005, RLS, internal API health and actual observations not verified. HELIX database untouched.
- Existing Node QA and P3 Python QA still on November 23 commits. No new deploy. Local checkout blocked: DNS resolution unavailable; PostgreSQL binaries, psycopg and duckdb absent.

New operator QA script runtime_gate.py checks unauthorized denial, health, matching worker heartbeat revision, telemetry, and six contextual-agent calls (two per BTC/ETH/SOL). Calls consume existing copilot quota, may record usage, and require explicit QA approval, a private acceptance origin, authorized QA actor and gateway credentials. External planner disabled. No actual calls made this turn. No public endpoints or provider approval changes.

Local tests: python -m unittest -v (3 test methods, including 9 failure subcases and 4 rejected origins); python -m py_compile runtime_gate.py, exit 0. Fixtures only. Exact tested Git blob hashes runtime_gate.py 47b5f73cc1370a904ca10ca5a615834e94f7fc1a and test_runtime_gate.py 9c75e452634cfd6b4231d3e7a77f218395cc5108.

Run from docs/veto-ai: python -m unittest -v test_runtime_gate; with authorized QA environment only, python runtime_gate.py. The runtime gate verifies coherent fresh returned evidence and reported worker revision, not independently the API commit, consecutive capture sequence, RLS or browser UX. No assertion of live success. API and worker must first be deployed from an approved candidate with reviewed isolated DB grants and immutable storage. Existing offline runner and live_sequence_acceptance remain necessary. No production merge, paid build, migration or service change.
