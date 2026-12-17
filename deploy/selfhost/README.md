# VETO — isolated web-only staging container

Status: **experimental source file only**. The web app is Node/Nitro. The Python 3.12+ collector/outcome worker, Postgres, ClickHouse and execution authority are independent services and are NOT started by this Dockerfile.

Build from the repository root:
```sh
docker build --pull --file deploy/selfhost/Dockerfile.web \
  --tag veto-web:recovery-staging .
```
This runs `npm ci`, then `npm run build` which invokes VETO's existing prebuild security, worker syntax/ingestion and paper tests. Node's Debian builder provides a Python 3 environment for scoped source tests; the production Python 3.12 worker still needs its separate compatibility/test/deploy gate. No RAILWAY_* variables are supplied to skip tests.

For an isolated web-only no-write smoke with safe staging settings:
```sh
docker run --rm --read-only --cap-drop=ALL \
  --tmpfs /tmp:rw,noexec,nosuid,size=64m \
  -p 127.0.0.1:3000:3000 --memory=1g --cpus=1 \
  --env-file /ABSOLUTE/PRIVATE/veto-staging.env \
  veto-web:recovery-staging
```

No default provider keys, trading credentials, real customer sessions, data collection or payment keys. When Postgres/ClickHouse are unavailable, the product must report unavailable evidence, never invent prices or market observations. Leave automated trading/order placement off.

Run full Python 3.12 worker unit and integration tests separately. High-memory ClickHouse and long-running ingestion must never be provisioned on an undersized shared app VPS. Database, Auth/RLS, paper trade authority, offsite backups and restoration require distinct approval.

See `docs/ops/RECOVERY_SAFE_CUTOVER_20261026.md`, `docs/VETO_DECISION_NETWORK_V100.md`, `services/veto_intelligence/README.md`.
