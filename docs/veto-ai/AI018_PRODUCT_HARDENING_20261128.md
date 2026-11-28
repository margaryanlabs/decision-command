# AI-018 — Sentinel safety and API boundaries

Baseline c0a6de70ee4978b276cee3d62184af7082fccc8c. User requested continuing corrections but leaving GitHub Actions untouched. No CI changes, deployment, billing, production data or migrations.

Fixes: daily creation quota cannot prevent cancellation; disabled new monitoring still allows authenticated listing/cancellation if schema exists, monitoring status explicitly MONITORING_DISABLED. Sentinel lists filtered by requested symbol and actor. Publication verifies existing anchor ID and close before updating watches. Proposed migrations bind anchors to exact completed observation evidence via composite FK; insertion policy checks initial last_close and thresholds against shared anchor. External planner consent now strict boolean. No migration applied; fresh disposable PostgreSQL RLS and role checks still required. Three new unit tests; separate local run to establish results. Existing watch retention limits and batch cap remain; no push delivery.

