# Cycle 233 — Render dependency and credential-name inventory (2026-12-12)
Production HOLD. QA source remains 31a9dae473bb88fde391b942d3fc99de79ad7a57; READY preview dpl_FXVRvmS5iR2mxJpe7qG2KwCZykgK. No deployment mutation.
## Render readback
Primary account: 25 services returned; 8 VETO-related names. No PostgreSQL instances returned.
Labssss: 63 services returned, including historical QA sites, Genesis, Mobile, Charts, AI, Eye and HELIX. Three PostgreSQL instances returned, all status suspended:
- veto-genesis-accept-db-afl3 dpg-dbvngenf3r2c73cqcpr0-a
- veto-helix-accept-db-afl3 dpg-dbvngenf3r2c73cqcps0-a
- veto-helix-execution-production-hve2 dpg-dc1anhff3r2c73c627hg-a
No retention, export, disk contents or live service availability verified. No deletion or resumption.
## Priority services / direct environment key counts
|Service|ID|Direct keys|
|---|---|---:|
|veto-genesis-ii-qa|srv-dc9ino3m8hqs73blbd00|5|
|veto-helix-live-spot-futures-hve2|srv-dc1anhff3r2c73c627g0|10|
|veto-intelligence-research-worker-afl3|srv-dbvnhvff3r2c73cqhco0|11|
|veto-intelligence-private-api-afl3|srv-dbvnh0nf3r2c73cqehr0|18|
|veto-helix-spot-worker-afl3|srv-dbvngvff3r2c73cqedp0|7|
|veto-charts-live|srv-dbqctpl6e07s73eri20g|71|
Names only, counts from direct service metadata; linked environment groups not included. Key presence does not establish validity or enabled flags. Sensitive values not accessed.
Critical recovery groups: VETO_RESEARCH_GATEWAY_TOKEN, VETO_RESEARCH_PRIVATE_ORIGIN, VETO_RESEARCH_S3_ENDPOINT, VETO_RESEARCH_S3_BUCKET, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY; CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN, GROQ_API_KEY; VETO_CHARTS_SUPABASE_URL, VETO_CHARTS_SUPABASE_PUBLISHABLE_KEY, VETO_CHARTS_SUPABASE_SECRET_KEY; VETO_CHARTS_EXCHANGE_VAULT_KEY_B64, VETO_CHARTS_NOWPAYMENTS_API_KEY, VETO_CHARTS_NOWPAYMENTS_IPN_SECRET; VETO_TELEGRAM_BOT_TOKEN, VETO_TELEGRAM_WEBHOOK_SECRET; VETO_HELIX_DATABASE_ADMIN_URL, VETO_HELIX_WORKER_PASSWORD and worker/shadow tokens. Recover in trusted secret store only; preserve vault key for authorized existing encrypted records, rotate according to recovery plan. No copied credential values.
## Runtime map (source evidence, not deployment proof)
deploy/render.genesis.yaml: FastAPI uvicorn veto_research.api:app, /health; research worker python -m veto_research.worker; spot worker python -m helix_execution.spot. deploy/render.genesis.acceptance.yaml: separate acceptance DBs, API/worker entrypoint deploy/render_genesis_acceptance.py. Research pinned boto3, duckdb, fastapi, httpx, numpy, psycopg, uvicorn. HELIX requirements httpx/psycopg. Intelligence has Python 3.12 Dockerfile and railway.toml /readyz; FinGPT and Kronos Dockerfiles and model dependencies; SENTINEL node .mjs worker and evidence modules. These continuous or native-compute workloads cannot be assumed equivalent to the static Vercel frontend.
Eight source Edge Function directories: product-events, veto-chart-paper-checkpoint, veto-chart-paper-worker, veto-charts-telegram, veto-exchange-vault, veto-governance-authority, veto-helix-paper-worker, veto-paper-lab-worker. Deployed versions and schedules not verified.
## Cloudflare
Authorized zone lookup by exact vetointelligence.com returned an empty list; no conclusion about registrar ownership, DNS existence or another account. Public HTTPS and DNS lookup unavailable through current web fetch. No DNS changes. Need authorized zone/registrar access and read-only record export before cutover.
## Next gates
P0 verify retention/export for suspended production HELIX DB and paused Decision Command DB; create independent encrypted source/database/object backups, including refs and LFS; verify restored hashes/schema/row counts. P1 inventory deployed function versions and schedule state; check gateway and safe read-only API contracts; select existing runtime only after resource/cost checks. P2 integrate unified app. All live trading, payment and external paid inference flags remain out of scope; actual previous live state unknown and must be independently reconciled. No production changes, no paid resources, no manual deploy.
